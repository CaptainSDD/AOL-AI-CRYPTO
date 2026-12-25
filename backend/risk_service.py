"""Local checkpoint registry and forecast journal. Requests trigger all work except what tend() does while the server runs."""
import asyncio
import hashlib
import json
import math
import sqlite3
import uuid
from contextlib import closing

from . import risk_models as model
from .market import now

H = model.H


def encode(data):
    return json.dumps(data,sort_keys=True,allow_nan=False)


class Registry:
    def __init__(self,path):
        self.path=path
        path.parent.mkdir(exist_ok=True,parents=True)
        with closing(self.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS bundles(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS active(one INTEGER PRIMARY KEY CHECK(one=1),
                    id TEXT NOT NULL REFERENCES bundles(id));
                CREATE TABLE IF NOT EXISTS activations(seq INTEGER PRIMARY KEY,id TEXT NOT NULL REFERENCES bundles(id),
                    at INTEGER NOT NULL, action TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS staged(one INTEGER PRIMARY KEY CHECK(one=1),
                    id TEXT NOT NULL,payload TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS forecast(id TEXT PRIMARY KEY,model TEXT NOT NULL,slot INTEGER NOT NULL,
                    bundle TEXT NOT NULL REFERENCES bundles(id),generated INTEGER NOT NULL,eligible INTEGER NOT NULL,
                    maturity INTEGER NOT NULL,payload TEXT NOT NULL,UNIQUE(model,slot,bundle));
                CREATE TABLE IF NOT EXISTS outcomes(slot INTEGER PRIMARY KEY,status TEXT NOT NULL,
                    actual REAL,checked INTEGER NOT NULL);
            """)

    def connect(self):
        db=sqlite3.connect(self.path)
        db.execute("PRAGMA foreign_keys=ON")
        return db

    @staticmethod
    def read(row):
        if row is None:
            return None
        cp=json.loads(row[1])
        if hashlib.sha256(row[1].encode()).hexdigest()!=row[0]:
            raise ValueError("Checkpoint content does not match its ID.")
        return {**cp,"id":row[0]}

    def active(self):
        with closing(self.connect()) as db:
            return self.read(db.execute("SELECT b.id,b.payload FROM bundles b JOIN active a ON a.id=b.id").fetchone())

    def activate(self,cp,when):
        candidate={**cp,"promotedAt":when,"validation":"Technical checks passed"}
        model.validate(candidate)
        model.require(cp["createdAt"]<=when and cp["cutoff"]==model.cutoff(model.slot(when)),
                      "Training finished outside the compatible checkpoint window.")
        payload=encode(candidate)
        key=hashlib.sha256(payload.encode()).hexdigest()
        with closing(self.connect()) as db, db:
            db.execute("INSERT OR IGNORE INTO bundles VALUES(?,?)",(key,payload))
            self.set_active(db,key,when,"promotion")
        return key

    def stage(self,cp,when):
        """Keeps next month's model aside, so the active one goes on serving the current slot."""
        model.validate(cp)
        model.require(cp["createdAt"]<=when and cp["cutoff"]==model.cutoff(model.slot(when)+2*model.D),
                      "Training finished outside the compatible checkpoint window.")
        payload=encode(cp)
        with closing(self.connect()) as db, db:
            db.execute("INSERT OR REPLACE INTO staged VALUES(1,?,?)",(hashlib.sha256(payload.encode()).hexdigest(),payload))

    def staged(self,cutoff):
        """The waiting model for this cutoff, or None when there is none or its content is damaged."""
        with closing(self.connect()) as db:
            row=db.execute("SELECT id,payload FROM staged").fetchone()
        try:
            cp=self.read(row)
        except ValueError:
            return None
        if cp is None or cp["cutoff"]!=cutoff:
            return None
        return {k:v for k,v in cp.items() if k!="id"}

    @staticmethod
    def set_active(db,key,when,action):
        db.execute("INSERT INTO active VALUES(1,?) ON CONFLICT(one) DO UPDATE SET id=excluded.id",(key,))
        db.execute("INSERT INTO activations(id,at,action) VALUES(?,?,?)",(key,when,action))

    @staticmethod
    def eligible(cp,t,clock):
        if cp is None:
            return False
        try:
            model.validate(cp)
        except (ValueError,KeyError,TypeError,ArithmeticError):
            return False
        return (cp["cutoff"]==model.cutoff(t) and 0<=t-cp["cutoff"]<=35*model.D
                and cp["nominalReady"]<=t+5000 and cp["completedAt"]<=cp["promotedAt"]<=clock)

    def rollback(self,key,t,clock):
        with closing(self.connect()) as db, db:
            cp=self.read(db.execute("SELECT id,payload FROM bundles WHERE id=?",(key,)).fetchone())
            if not self.eligible(cp,t,clock) or clock>=t+H:
                raise ValueError("This checkpoint is incompatible, stale, or the forecast window has closed.")
            self.set_active(db,key,clock,"rollback")

    @staticmethod
    def summary(cp):
        if cp is None:
            return None
        summary={k:cp[k] for k in ("id","version","cutoff","nominalReady","startedAt","completedAt",
                                    "promotedAt","rows","latestLabel","validation","cohort")}
        summary["methods"]={k:f'{cp["id"]}:{k}' for k in model.METHODS}
        return summary

    def history(self,t,clock):
        with closing(self.connect()) as db:
            result=[]
            for row in db.execute("SELECT id,payload FROM bundles ORDER BY rowid DESC LIMIT 100"):
                cp=self.read(row)
                result.append({**self.summary(cp),"eligible":self.eligible(cp,t,clock) and clock<t+H})
            return result

    def for_slot(self,t,key):
        with closing(self.connect()) as db:
            return [json.loads(r[0]) for r in db.execute(
                "SELECT payload FROM forecast WHERE slot=? AND bundle=? ORDER BY model",(t,key))]

    def append(self,records):
        with closing(self.connect()) as db, db:
            db.executemany("INSERT OR IGNORE INTO forecast VALUES(?,?,?,?,?,?,?,?)",[
                (r["id"],r["model"],r["decision"],r["checkpoint"],r["generatedAt"],int(r["eligible"]),
                 r["maturity"],encode(r)) for r in records])

    def unresolved(self,clock):
        with closing(self.connect()) as db:
            return [r[0] for r in db.execute("""SELECT DISTINCT f.slot FROM forecast f LEFT JOIN outcomes o
                ON f.slot=o.slot WHERE f.maturity<=? AND (o.actual IS NULL)
                ORDER BY COALESCE(o.checked,0), f.slot LIMIT 32""",(clock,))]

    def outcome(self,t,status,value,clock):
        with closing(self.connect()) as db, db:
            db.execute("""INSERT INTO outcomes VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET
                status=excluded.status,actual=excluded.actual,checked=excluded.checked WHERE outcomes.actual IS NULL""",
                (t,status,value,clock))

    def journal(self):
        with closing(self.connect()) as db:
            rows=db.execute("""SELECT f.payload,o.status,o.actual FROM forecast f LEFT JOIN outcomes o
                ON f.slot=o.slot ORDER BY f.slot,f.generated,f.id""").fetchall()
        records=[{**json.loads(p),"outcomeStatus":s or "pending","actual":a} for p,s,a in rows]
        matched={}
        first_bundle={}
        for r in records:
            if r["eligible"] and r["actual"] is not None:
                key=r["decision"]
                if r["checkpoint"]==first_bundle.setdefault(key,r["checkpoint"]):
                    matched.setdefault((r["model"],key),r)
        metrics={}
        for k in model.METHODS:
            selected=[r for (m,_),r in matched.items() if m==k]
            if not selected:
                continue
            q=k.startswith("Q")
            comp="Q0" if q else "M0"
            pairs=[(r,matched.get((comp,r["decision"]))) for r in selected]
            pairs=[(r,b) for r,b in pairs if b and b["checkpoint"]==r["checkpoint"]]
            if not pairs:
                continue
            def loss(r):
                f,y=r["variance"],r["actual"]
                return max(.9*(y-f),-.1*(y-f)) if q else math.log(f)+y/f
            metrics[k]=dict(n=len(pairs),first=pairs[0][0]["decision"],last=pairs[-1][0]["decision"],
                            loss=sum(loss(r) for r,b in pairs)/len(pairs),benchmarkLoss=sum(loss(b) for r,b in pairs)/len(pairs),
                            metric="Pinball loss" if q else "QLIKE")
        # One forecast is four model rows, so people see forecasts, each in exactly one group.
        slots={}
        for r in records:
            slots.setdefault(r["decision"],[]).append(r)
        forecasts=dict(scored=0,waiting=0,late=0,missing=0)
        for rows in slots.values():
            status=next((r["outcomeStatus"] for r in rows if r["eligible"]),None)
            forecasts["late" if status is None else "waiting" if status=="pending"
                      else "missing" if status in ("missing","invalid") else "scored"]+=1
        return dict(records=records[-200:],total=len(records),metrics=metrics,forecasts=forecasts,
                    excluded=sum(not r["eligible"] for r in records),
                    missing=sum(r["outcomeStatus"] in ("missing","invalid") for r in records),
                    pending=sum(r["outcomeStatus"]=="pending" for r in records),
                    matured=len(matched))


class RiskService:
    def __init__(self,market,path,clock=now):
        self.market=market
        self.registry=Registry(path)
        self.clock=clock
        self.task=None
        self.reconcile_task=None
        self.past=None
        self.job={"status":"idle","stage":"Awaiting manual refresh."}

    def status(self):
        try:
            cp=self.registry.active()
            current=self.registry.summary(cp)
            if current:
                current["eligible"]=self.registry.eligible(cp,self.current(),self.clock())
            return {**self.job,"active":current,"next":self.upcoming()}
        except (ValueError,KeyError,TypeError):
            return {**self.job,"active":None,"activeError":"The active checkpoint failed its integrity check."}

    def current(self):
        return model.slot(self.clock())

    def usable(self):
        try:
            return self.registry.active()
        except (ValueError,KeyError,TypeError):
            return None

    def upcoming(self):
        """The next slot, whether a model is ready for it, and when that month's data allows training."""
        t=self.current()+2*model.D
        cutoff=model.cutoff(t)
        staged=self.registry.staged(cutoff) is not None
        active=self.registry.eligible(self.usable(),t,t+5000)
        return dict(slot=t,ready=active or staged,staged=staged and not active,trainableAt=cutoff+6*H)

    def due(self):
        """The slot that lacks a model now: the current one, else the next once its month's data is complete."""
        t,clock=self.current(),self.clock()
        if not self.registry.eligible(self.usable(),t,clock):
            return t
        after=self.upcoming()
        return None if after["ready"] or clock<after["trainableAt"] else after["slot"]

    def promote(self):
        """Puts the waiting model to work once its first slot has opened."""
        t,clock=self.current(),self.clock()
        cp=self.registry.staged(model.cutoff(t))
        if cp and not self.registry.eligible(self.usable(),t,clock):
            self.registry.activate(cp,clock)

    async def tend(self,pause=600):
        """Retrains for each new month and issues each forecast inside its scoring window, so no page has to be open.
        The first training stays the user's choice."""
        while True:
            try:
                self.promote()
                if self.usable() is not None:
                    if self.due() is not None:
                        self.start()
                    t=self.current()
                    if t+5000<=self.clock()<t+H:
                        await self.predictions()
            except (ValueError,KeyError,TypeError,ArithmeticError,OSError,sqlite3.Error):
                pass
            await asyncio.sleep(pause)

    async def bars(self,start,end,progress=False):
        output, receipts={},[]
        chunk=1000*H
        block=start//chunk*chunk
        for t in range(block,end,chunk):
            # Stable, bounded cache keys allow reuse across monthly checkpoints.
            bound=min(t+chunk,end)
            response=await self.market.bars("1h",1000,startTime=t,endTime=bound-1)
            stamp=response.get("receivedAt")
            model.require(type(stamp) is int and 0<stamp<=self.clock() and response.get("data"),
                          "Binance hourly candles or their receipt timestamp are unavailable.")
            for row in response["data"]:
                k=row["t"]
                if start<=k<end:
                    model.require(t<=k<bound and k%H==0 and row["end"]==k+H and k not in output
                                  and row["end"]+5000<=stamp,
                                  "Duplicate, misaligned or incomplete hourly candle.")
                    output[k]=row
                    receipts.append(stamp)
            if progress:
                self.job["progress"]=min(.84,.05+.79*(bound-block)/(end-block))
        model.require(bool(receipts), "No completed candles in the requested window.")
        return output,max(receipts)

    def start(self):
        if self.task is None or self.task.done():
            self.job=dict(status="loading",stage="Checking registry",progress=.02)
            self.task=asyncio.create_task(self.refresh())
        return self.status()

    async def refresh(self):
        try:
            self.promote()
            t=self.due()
            if t is None:
                self.job=dict(status="ready",stage="Compatible checkpoint already active",progress=1)
                return
            c=model.cutoff(t)
            self.job["stage"]="Retrieving completed hourly candles"
            bars,receipt=await self.bars(model.window(c)-721*H,c,True)
            self.job.update(stage="Fitting and validating all four methods",progress=.88)
            candidate=await asyncio.to_thread(model.fit,bars,c,self.clock(),self.clock)
            candidate["marketReceipt"]=receipt
            if c==model.cutoff(self.current()):
                self.registry.activate(candidate,self.clock())
                stage="Complete bundle passed technical validation"
            else:
                self.registry.stage(candidate,self.clock())
                stage="Complete bundle staged for the next month"
            self.job=dict(status="ready",stage=stage,progress=1)
        except (ValueError, KeyError, TypeError, ArithmeticError, OSError, sqlite3.Error, RuntimeError) as exc:
            reason=str(exc) if isinstance(exc,ValueError) else "Checkpoint refresh failed technical validation or storage."
            self.job=dict(status="unavailable",stage=reason,progress=0)

    async def predictions(self):
        t=self.current()
        base=dict(decision=t,targetStart=t+H,targetEnd=t+25*H,maturity=t+26*H+5000)
        missed=self.clock()>=t+H
        extra=dict(training=self.task is not None and not self.task.done())
        try:
            self.promote()
            extra["next"]=self.upcoming()
            cp=self.registry.active()
            if not self.registry.eligible(cp,t,self.clock()):
                reason="No compatible checkpoint. Refresh Product Models."
                if missed:
                    reason+=" The prospective window for this slot has closed."
                return {**base,**extra,"status":"unavailable","reason":reason,"records":[]}
            saved=self.registry.for_slot(t,cp["id"])
            if saved:
                return {**base,**extra,"status":"ready","records":saved}
            bars,received=await self.bars(t-721*H,t)
            x=model.features(bars,t)
            estimates=model.forecast(cp,x)
            generated=self.clock()
            model.require(received<=generated and received>=t,"The completed candle was not valid at forecast time.")
            eligible=(t+5000<=generated<t+H and cp["completedAt"]<=cp["promotedAt"]<=generated and
                      model.slot(generated)==t and self.registry.active()["id"]==cp["id"])
            feature_data=[(k,bars[k]["close"]) for k in sorted(bars)]
            digest=hashlib.sha256(encode(feature_data).encode()).hexdigest()
            records=[dict(**base,id=uuid.uuid4().hex,model=k,checkpoint=cp["id"],
                          modelCheckpoint=f'{cp["id"]}:{k}',generatedAt=generated,
                          nominalFeatureAvailable=t+5000,actualDataReceipt=received,features=x.tolist(),
                          variance=value,volatility=math.sqrt(value),eligible=eligible,
                          classification="prospective" if eligible else "retrospective",
                          benchmarkVariance=estimates["M0" if k.startswith("M") else "Q0"],
                          dataDigest=digest,rows=cp["rows"],cutoff=cp["cutoff"],completedAt=cp["completedAt"],
                          nominalReady=cp["nominalReady"],version=cp["version"]) for k,value in estimates.items()]
            self.registry.append(records)
            return {**base,**extra,"status":"ready","records":self.registry.for_slot(t,cp["id"])}
        except (ValueError,KeyError,TypeError,ArithmeticError,sqlite3.Error,OSError):
            return {**base,**extra,"status":"unavailable","records":[],
                    "reason":"Completed hourly history, receipt evidence or a valid checkpoint is unavailable."}

    async def year(self):
        """Realized volatility of each complete forecast-style day in the past year, and of every 7 days in a row as a daily average, both sorted.
        A day is compared with days and a 7-day average with 7-day averages, because averages spread less."""
        last=(self.clock()-26*H-5000)//model.D*model.D
        if self.past is None or self.past["last"]!=last:
            first=last-364*model.D
            try:
                bars,_=await self.bars(first+H,last+26*H)
            except (ValueError,KeyError,TypeError):
                return dict(status="unavailable",values=[],weeks=[])
            days=[]
            for t in range(first,last+1,model.D):
                try:
                    days.append(model.target(bars,t))
                except ValueError:
                    days.append(None)
            known=[v for v in days if v is not None]
            if len(known)<300:
                return dict(status="unavailable",values=[],weeks=[])
            spans=[days[i:i+7] for i in range(len(days)-6)]
            daily=lambda variances:sorted(round(math.sqrt(v),6) for v in variances)
            self.past=dict(status="ready",last=last,values=daily(known),weeks=daily(sum(s)/7 for s in spans if None not in s))
        return self.past

    async def reconcile(self):
        for t in self.registry.unresolved(self.clock()):
            try:
                bars,_=await self.bars(t+H,t+26*H)
            except (ValueError,KeyError,TypeError):
                self.registry.outcome(t,"missing",None,self.clock())
                continue
            try:
                value=model.target(bars,t)
            except (ValueError,KeyError,TypeError):
                status="missing" if len(bars)<25 else "invalid"
                self.registry.outcome(t,status,None,self.clock())
            else:
                self.registry.outcome(t,"ready",value,self.clock())
