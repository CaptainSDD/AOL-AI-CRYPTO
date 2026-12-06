"""Public market data, fixed origins, bounded retries and persisted observations."""
import asyncio
import json
import math
import sqlite3
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / "runtime"
SPOT = "https://data-api.binance.vision"
GATE = "https://api.gateio.ws"
GATE_CONTRACT = "BTC_USDT"
INTERVALS = {"15m":900_000, "1h":3_600_000, "4h":14_400_000, "1d":86_400_000}

def now():
    return time.time_ns() // 1_000_000

def positive(value):
    value = float(value)
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Invalid price")
    return value

def number(value):
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Invalid market value")
    return value

def stamp(value):
    value = int(value)
    if not 1_500_000_000_000 <= value <= now() + 120_000:
        raise ValueError("Invalid market timestamp")
    return value

def candles(raw, interval):
    result = []
    step = INTERVALS[interval]
    for row in raw:
        t = stamp(row[0])
        o,h,l,c = map(positive,row[1:5])
        v,buy = number(row[5]),number(row[9])
        if t % step or int(row[6]) != t+step-1 or l>min(o,c) or h<max(o,c) or not 0<=buy<=v or (result and t<=result[-1]["t"]):
            raise ValueError("Invalid candle sequence")
        result.append(dict(t=t,open=o,high=h,low=l,close=c,volume=v,buy=buy,end=t+step))
    if not result:
        raise ValueError("Empty candle series")
    return result

def ticker(raw):
    if raw["symbol"]!="BTCUSDT":
        raise ValueError("Unexpected symbol")
    return dict(price=positive(raw["lastPrice"]), change=number(raw["priceChangePercent"]),
                high=positive(raw["highPrice"]),low=positive(raw["lowPrice"]),
                volume=number(raw["quoteVolume"]),sourceTime=stamp(raw["closeTime"]))

def gate_history(raw, timestamp, field, parse):
    if not isinstance(raw,list) or not raw:
        raise ValueError("Empty Gate history")
    rows=[]
    for row in raw:
        seconds=row[timestamp]
        if type(seconds) is not int or row.get("contract",GATE_CONTRACT)!=GATE_CONTRACT:
            raise ValueError("Unexpected Gate timestamp or contract")
        rows.append(dict(t=stamp(seconds*1000),value=parse(row[field])))
    rows.sort(key=lambda row:row["t"])
    if len({row["t"] for row in rows})!=len(rows):
        raise ValueError("Duplicate Gate observation")
    return rows

class PublicMarket:
    def __init__(self, client):
        self.client=client
        self.pending={}
        self.blocked={}
        self.memory={}
        RUNTIME.mkdir(exist_ok=True)
        self.db=sqlite3.connect(RUNTIME/"market.sqlite3")
        self.db.execute("CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, received INTEGER NOT NULL)")
    async def get(self, origin, path, params, validate, ttl, stale, source_time=None, complete_history=False):
        key=json.dumps([origin,path,params],sort_keys=True)
        cached=self.memory.get(key)
        if cached is None:
            row=self.db.execute("SELECT body,received FROM cache WHERE key=?", (key,)).fetchone()
            if row:
                cached=(json.loads(row[0]),row[1])
        if cached and complete_history:
            rows,receipt=cached
            start=params["startTime"]
            if len(rows)==1000 and all(row["t"]==start+i*3600000 for i,row in enumerate(rows)) and rows[-1]["end"]+5000<=receipt:
                return self.package(cached,"cached",stale,source_time)
        if cached and now()-cached[1]<ttl:
            return self.package(cached,"cached",stale,source_time)
        if key not in self.pending:
            task=asyncio.create_task(self.fetch(key,origin,path,params,validate,cached,stale,source_time))
            self.pending[key]=task
            task.add_done_callback(lambda _: self.pending.pop(key,None))
        return await asyncio.shield(self.pending[key])
    @staticmethod
    def package(cached,status,stale,source_time):
        data, received=cached
        event=source_time(data) if source_time else None
        age=now()-min(received,event if event is not None else received)
        return dict(data=data,status="stale" if age>stale else status,receivedAt=received,sourceTime=event)
    async def fetch(self,key,origin,path,params,validate,cached,stale,source_time):
        if now()>=self.blocked.get(origin,0):
            for attempt in range(2):
                try:
                    reply=await self.client.get(origin+path,params=params)
                    if reply.status_code in (418,429):
                        retry=reply.headers.get("Retry-After","60")
                        self.blocked[origin]=now()+1000*(max(1,int(retry)) if retry.isdigit() else 60)
                        break
                    reply.raise_for_status()
                    data=validate(reply.json())
                    received=now()
                    self.memory[key]=(data,received)
                    self.db.execute("INSERT OR REPLACE INTO cache VALUES(?,?,?)",(key,json.dumps(data,allow_nan=False),received))
                    self.db.commit()
                    return self.package((data,received),"snapshot",stale,source_time)
                except (httpx.TransportError,httpx.HTTPStatusError,ValueError,KeyError,IndexError,TypeError):
                    if attempt==0:
                        await asyncio.sleep(.4)
        if cached:
            return self.package(cached,"stale",stale,source_time)
        return dict(data=None,status="unavailable",receivedAt=None,sourceTime=None)
    async def bars(self,interval,limit=240,**bounds):
        start=bounds.get("startTime")
        end=bounds.get("endTime")
        complete_history=(interval=="1h" and limit==1000 and start is not None and end is not None
                          and end-start+1==1000*3600000 and end+5001<=now())
        return await self.get(SPOT,"/api/v3/klines",dict(symbol="BTCUSDT",interval=interval,limit=limit,**bounds),
           lambda rows:candles(rows,interval),20_000 if not bounds else 604_800_000,2*INTERVALS[interval],
            lambda rows:rows[-1]["t"],complete_history)
    async def quote(self):
        return await self.get(SPOT,"/api/v3/ticker/24hr",{"symbol":"BTCUSDT"},ticker,4000,60_000,lambda row:row["sourceTime"])
    async def derivatives(self):
        contract={"contract":GATE_CONTRACT}
        funding,interest=await asyncio.gather(
            self.get(GATE,"/api/v4/futures/usdt/funding_rate",{**contract,"limit":36},
                     lambda rows:gate_history(rows,"t","r",number),120_000,43_200_000,lambda rows:rows[-1]["t"]),
            self.get(GATE,"/api/v4/futures/usdt/contract_stats",{**contract,"interval":"1h","limit":120},
                     lambda rows:gate_history(rows,"time","open_interest",positive),120_000,7_200_000,lambda rows:rows[-1]["t"]))
        return dict(source="Gate",contract=GATE_CONTRACT,funding=funding,interest=interest)

