"""Numeric product checkpoints and causal feature adapters."""
from dataclasses import dataclass
from datetime import datetime, timezone
import asyncio
import hashlib
import json
import logging
import math

import numpy as np
from sklearn.linear_model import LogisticRegression, Ridge, LinearRegression
from .market import RUNTIME, now

H=3_600_000
D=24*H
ANCHOR=1577836800000

@dataclass(frozen=True)
class ModelAdapter:
    id: str
    name: str
    target: str
    features: tuple
    lookback: int
    units: str
    validation: str="Experimental product model"
    version: str="product-1"
    horizon: str="7 days"

    def inputs(self, rows, t):
        """Build causal feature vector from contiguous completed hourly bars before timestamp t."""
        bars=[r for r in rows if t-self.lookback*H<=r["t"]<t]
        if len(bars)!=self.lookback or any(r["t"]!=t-(self.lookback-i)*H for i,r in enumerate(bars)):
            raise ValueError("Completed hourly history has gaps or is too short.")
        closes=np.array([r["close"] for r in bars])
        if self.id=="har":
            returns=np.diff(np.log(closes))
            return np.array([np.sum(returns[-24:]**2),np.sum(returns[-168:]**2)/7,np.sum(returns**2)/30])
        closes=closes[23::24]
        if self.id=="trend":
            return np.array([math.log(closes[-1]/closes[-29])])
        returns=np.diff(np.log(closes))
        den=np.std(returns[-30:],ddof=1)
        if den<=0:
            raise ValueError("Volatility denominator is zero.")
        return np.array([math.log(closes[-1]/closes[-x]) for x in (8,29,91)]+[np.std(returns[-7:],ddof=1)/den])

    def predict(self, x, cp):
        """Score a feature vector using a validated numeric checkpoint and return the signal payload."""
        mean,scale,beta=(np.asarray(cp[k],dtype=float) for k in ("mean","scale","beta"))
        if any(a.shape!=x.shape or not np.isfinite(a).all() for a in (mean,scale,beta)) or (scale<=0).any() or not math.isfinite(cp["intercept"]):
            raise ValueError("Invalid numeric checkpoint.")
        terms=(x-mean)/scale*beta
        score=float(cp["intercept"]+sum(terms))
        if self.id=="logistic":
            p=1/(1+math.exp(-max(-700,min(700,score))))
            return {"signal":"BUY" if p>.5 else "WAIT","value":p,"score":score,"terms":terms.tolist()}
        if self.id=="har":
            return {"signal":"RISK FORECAST","value":math.sqrt(7*max(score,1e-12)),"score":score,"terms":terms.tolist(),"clipped":score<1e-12}
        return {"signal":"BUY" if score>-math.log(.996)+.001 else "WAIT","value":score,"score":score,"terms":terms.tolist()}

SWING=("Momentum 7d","Momentum 28d","Momentum 90d","Volatility ratio 7d / 30d")
MODELS={
    "ridge":ModelAdapter("ridge","Ridge Return","Gross log return",SWING,2184,"log return"),
    "logistic":ModelAdapter("logistic","Logistic Probability","Probability of beating 40 bps",SWING,2184,"probability"),
    "har":ModelAdapter("har","HAR Volatility","Realized variance in the reference holding window",("Realized variance 1d","Daily variance 7d","Daily variance 30d"),721,"daily variance"),
    "trend":ModelAdapter("trend","Deterministic Trend","28-day momentum rule",("Momentum 28d",),696,"log return","Rule-based benchmark"),
    "oi":ModelAdapter("oi","Open Interest","Reserved integration",(),0,"","Unavailable")
}

def latest_signal(clock):
    """Return the most recent 8-day grid timestamp (ms) before clock."""
    return ANCHOR+((clock-5000-ANCHOR)//(8*D))*8*D

def cutoff(signal):
    """Return the eligible monthly training cutoff timestamp (UTC ms) for a signal slot."""
    d=datetime.fromtimestamp(signal/1000,timezone.utc)
    first=d.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    out=int(first.timestamp()*1000)
    if signal<out+6*H:
        out=int(datetime(first.year if first.month>1 else first.year-1, first.month-1 or 12,1,tzinfo=timezone.utc).timestamp()*1000)
    return out

def fit_all(rows, cut):
    """Fit Ridge, Logistic, and HAR checkpoints from 3 years of mature hourly samples up to cut."""
    by_time={r["t"]:r for r in rows}
    x={m:[] for m in ("ridge","logistic","har")}
    y={m:[] for m in x}
    times={m:[] for m in x}
    day=datetime.fromtimestamp(cut/1000,timezone.utc)
    oldest=int(day.replace(year=day.year-3).timestamp()*1000)
    for t in range(oldest,cut-8*D-H-5000+1,D):
        path=[by_time.get(k) for k in range(t+D,t+8*D+H,H)]
        if any(r is None for r in path):
            continue
        prices=np.log([r["open"] for r in path])
        ret=float(prices[-1]-prices[0])
        for model in x:
            adapter=MODELS[model]
            history=[by_time.get(k) for k in range(t-adapter.lookback*H,t,H)]
            if any(r is None for r in history):
                continue
            try:
                features=adapter.inputs(history,t)
            except ValueError:
                continue
            x[model].append(features)
            times[model].append(t)
            y[model].append(ret if model=="ridge" else int(ret>-math.log(.996)) if model=="logistic" else float(np.sum(np.diff(prices)**2)/7))
    result={}
    for model, samples in x.items():
        if len(samples)<800 or model=="logistic" and len(set(y[model]))<2:
            continue
        arr=np.array(samples)
        mean=arr.mean(axis=0)
        scale=arr.std(axis=0)
        scale[scale==0]=1
        estimator={"ridge": Ridge(alpha=.1*len(arr),solver="svd"),
                   "logistic":LogisticRegression(C=1,solver="lbfgs",max_iter=2000,tol=1e-8),
                   "har":LinearRegression()}[model]
        estimator.fit((arr-mean)/scale,y[model])
        if model=="logistic" and max(estimator.n_iter_)>=2000:
            continue
        result[model]={"version":MODELS[model].version,"cutoff":cut,"trainedAt":now(),"rows":len(arr),
                       "firstTrainingSignal":times[model][0],"lastTrainingSignal":times[model][-1],
                       "dataDigest":hashlib.sha256(np.column_stack([times[model],arr,y[model]]).astype("<f8").tobytes()).hexdigest(),
                       "source":"Binance public spot hourly candles","mean":mean.tolist(),"scale":scale.tolist(),
                       "beta":np.asarray(estimator.coef_).reshape(-1).tolist(),
                       "intercept":float(np.asarray(estimator.intercept_).item())}
    return result

class Models:
    """Manages product checkpoint refreshes and cached model predictions."""

    def __init__(self,market):
        self.market=market
        self.task=None
        self.status="idle"
        self.predictions={}
        self.path=RUNTIME/"product-checkpoints.json"

    async def refresh(self):
        """Fetch hourly history, fit checkpoints in a background thread, and atomically save them."""
        self.status="loading"
        try:
            cut=cutoff(latest_signal(now()))
            existing=json.loads(self.path.read_text()) if self.path.exists() else {}
            if all(existing.get(m,{}).get("cutoff")==cut and existing[m].get("version")==MODELS[m].version for m in ("ridge","logistic","har")):
                self.status="ready"
                return
            day=datetime.fromtimestamp(cut/1000,timezone.utc)
            start=int(day.replace(year=day.year-3).timestamp()*1000)-91*D
            rows=[]
            for t in range(start,cut,1000*H):
                response=await self.market.bars("1h",1000,startTime=t,endTime=min(t+1000*H,cut)-1)
                if not response["data"]:
                    raise ValueError("Binance training history unavailable.")
                rows.extend(response["data"])
            rows=list({r["t"]:r for r in rows}.values())
            data=await asyncio.to_thread(fit_all,rows,cut)
            if not data:
                raise ValueError("Insufficient valid mature training samples.")
            self.path.parent.mkdir(exist_ok=True)
            temp=self.path.with_suffix(".tmp")
            temp.write_text(json.dumps(data,allow_nan=False),encoding="utf8")
            temp.replace(self.path)
            self.status="ready"
        except (ValueError,OSError):
            self.status="unavailable"
        except Exception:
            logging.getLogger(__name__).exception("Product checkpoint refresh failed")
            self.status="unavailable"

    async def prediction(self,model):
        """Compute or return the cached prediction for a model at the current 8-day signal slot."""
        adapter=MODELS[model]
        signal=latest_signal(now())
        base=dict(id=model,name=adapter.name,version=adapter.version,horizon=adapter.horizon,
                  target=adapter.target,units=adapter.units,validation=adapter.validation,featureNames=adapter.features,
                  signalTime=signal,refresh=self.status,signal="UNAVAILABLE")
        if model=="oi":
            return {**base,"reason":"A compatible Open Interest checkpoint is unavailable."}
        try:
            cp=None
            if model!="trend":
                data=json.loads(self.path.read_text()) if self.path.exists() else {}
                cp=data.get(model)
                if not cp or cp["version"]!=adapter.version or cp["cutoff"]!=cutoff(signal) or signal-cp["cutoff"]>35*D:
                    return {**base,"reason":"Refresh the experimental product checkpoints to score this decision slot."}
            cache_key=(model,signal,cp.get("trainedAt") if cp else None)
            if cache_key in self.predictions:
                return {**base,**self.predictions[cache_key]}
            start=signal-adapter.lookback*H
            replies=await asyncio.gather(*(self.market.bars("1h",1000,startTime=t,endTime=min(t+1000*H,signal)-1)
                                           for t in range(start,signal,1000*H)))
            rows=[r for reply in replies for r in (reply["data"] or [])]
            x=adapter.inputs(rows,signal)
            output=adapter.predict(x,cp) if cp else {"signal":"BUY" if x[0]>0 else "WAIT","value":float(x[0]),"terms":None}
            result={**output,"features":x.tolist(),"intercept":cp["intercept"] if cp else None,
                    "trainingRows":cp["rows"] if cp else None,"cutoff":cp["cutoff"] if cp else None,
                    "classification":"retrospective" if cp and (not isinstance(cp.get("trainedAt"),int)
                        or max(now(),cp["trainedAt"])>=signal+D) else "experimental",
                    "predictedAt":now()}
            self.predictions={key:value for key,value in self.predictions.items() if key[1]==signal and key[0]!=model}
            self.predictions[cache_key]=result
            return {**base,**result}
        except (ValueError,KeyError,TypeError,OSError):
            return {**base,"reason":"Compatible completed candles or numeric model parameters are unavailable."}

