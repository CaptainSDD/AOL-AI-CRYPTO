"""Serve the production build with isolated, deterministic inputs for browser checks."""
from contextlib import asynccontextmanager
from pathlib import Path
import tempfile
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import run
import uvicorn
from test_risk_v2 import T, C, Feed, candles, m, service, app


class Market(Feed):
    async def bars(self,interval,limit=240,**bounds):
        if bounds:
            return await super().bars(interval,limit,**bounds)
        values=[]
        step={"15m":m.H//4,"1h":m.H,"4h":4*m.H,"1d":m.D}[interval]
        for t in range(T-((1000 if interval=="1h" else 65)*step),T,step):
            value=65000+(t-T)*.0000002
            values.append(dict(t=t,end=t+step,open=value,close=value+3,high=value+15,low=value-15,volume=25,buy=14))
        return dict(data=values,receivedAt=self.clock(),status="snapshot")

    async def quote(self):
        return dict(data={"price":65000,"change":1.3,"high":65500,"low":64200,"volume":1000,
                          "sourceTime":self.clock()},status="snapshot",receivedAt=self.clock(),sourceTime=self.clock())

    async def derivatives(self):
        return {"source":"Gate","contract":"BTC_USDT","funding":{"data":None},"interest":{"data":None}}


class Legacy:
    async def prediction(self,model):
        return dict(id=model,signal="UNAVAILABLE",reason="This browser fixture uses isolated V2 models.")


@asynccontextmanager
async def lifespan(app):
    with tempfile.TemporaryDirectory() as tmp:
        block=1000*m.H
        fixture=candles((m.window(C)-721*m.H)//block*block,T+27*m.H)
        app.state.market=Market(fixture,lambda:T+300_000)
        app.state.models=Legacy()
        app.state.risk=service.RiskService(app.state.market,Path(tmp)/"risk.sqlite3",app.state.market.clock)
        yield


if __name__=="__main__":
    app.router.lifespan_context=lifespan
    uvicorn.run(app,host="127.0.0.1",port=8766)
