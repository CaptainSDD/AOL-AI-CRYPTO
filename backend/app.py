import asyncio
from contextlib import asynccontextmanager
import math
import os
from pathlib import Path
from typing import Literal

import httpx
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from .market import PublicMarket, now, INTERVALS, RUNTIME
from .models import Models, MODELS
from .risk_service import RiskService
from .research_metrics import RESEARCH_METRICS

@asynccontextmanager
async def lifespan(app):
    async with httpx.AsyncClient(timeout=httpx.Timeout(7,connect=5),limits=httpx.Limits(max_connections=8)) as client:
        app.state.market=PublicMarket(client)
        app.state.models=Models(app.state.market)
        app.state.risk=RiskService(app.state.market,RUNTIME/"risk-registry.sqlite3")
        keeper=asyncio.create_task(app.state.risk.tend())
        yield
        keeper.cancel()
        await asyncio.gather(keeper,return_exceptions=True)
        risk_jobs=[task for task in (app.state.risk.task,app.state.risk.reconcile_task) if task]
        for task in risk_jobs:
            task.cancel()
        await asyncio.gather(*risk_jobs,return_exceptions=True)
        models=app.state.models
        if models.task and not models.task.done():
            models.task.cancel()
            await asyncio.gather(models.task,return_exceptions=True)
        pending=list(app.state.market.pending.values())
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending,return_exceptions=True)
        app.state.market.db.close()

app=FastAPI(title="Quantara",lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
extra_hosts=[h.strip() for h in os.environ.get("QUANTARA_ALLOWED_HOSTS","").split(",") if h.strip()]
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["localhost","127.0.0.1","testserver",*extra_hosts])

@app.middleware("http")
async def no_stale_html(request:Request,call_next):
    response=await call_next(request)
    if request.url.path in ("/","/index.html") or "text/html" in response.headers.get("content-type",""):
        response.headers["Cache-Control"]="no-store, must-revalidate"
    return response

def stress(sigma,hours,bps,budget,cap):
    if not all(math.isfinite(x) for x in (sigma,hours,bps,budget,cap)) or not (sigma>=0 and hours>0 and 0<=bps<10000 and 0<budget<=1 and 0<cap<=1):
        raise ValueError("Invalid risk inputs")
    loss=-math.expm1(-3*max(sigma,.0025)*math.sqrt(hours)+math.log1p(-bps/10000))
    return loss,min(cap,budget/loss)

@app.get("/api/health")
async def health():
    return {"status":"ok"}

@app.get("/api/quote")
async def quote(request:Request):
    return await request.app.state.market.quote()

@app.get("/api/candles")
async def bars(request:Request,interval:Literal["15m","1h","4h","1d"]="1h"):
    return await request.app.state.market.bars(interval)

@app.get("/api/derivatives")
async def derivatives(request:Request):
    return await request.app.state.market.derivatives()

@app.get("/api/conditions")
async def conditions(request:Request):
    reply=await request.app.state.market.bars("1h",1000)
    rows=[r for r in reply["data"] or [] if r["end"]+5000<=now()][-721:]
    trailing=rows[-24:]
    if len(rows)!=721 or any(b["t"]-a["t"]!=3600000 for a,b in zip(rows,rows[1:])):
        return {"status":"unavailable","reason":"721 contiguous completed hourly closes are required."}
    c=np.array([r["close"] for r in rows])
    returns=np.diff(np.log(c))
    week=float(np.sqrt(np.sum(returns[-168:]**2)))
    month=float(np.sqrt(np.sum(returns**2)))
    volume=sum(r["volume"] for r in trailing)
    return dict(status=reply["status"],sourceTime=rows[-1]["end"],receivedAt=reply["receivedAt"],
                momentum={str(h):float(c[-1]/c[-1-h]-1) for h in (4,24,168,672)},
                vol7=week,vol30=month,sigma=float(returns.std(ddof=1)),volume=volume,
                taker=sum(r["buy"] for r in trailing)/volume if volume else None,
                regime="Above 28-day reference" if c[-1]>c[-673] else "Below 28-day reference")

@app.get("/api/prediction")
async def prediction(request:Request,model:Literal["ridge","logistic","har","trend","oi"]="ridge"):
    return await request.app.state.models.prediction(model)

def require_action(request,action):
    origin=request.headers.get("origin")
    host=request.headers.get("host")
    if (request.headers.get("x-quantara-action")!=action or
        request.headers.get("sec-fetch-site") in ("cross-site","same-site") or
        (origin is not None and origin!=f"{request.url.scheme}://{host}")):
        raise HTTPException(403,"Use the same-origin local model workspace.")


@app.post("/api/models/refresh")
async def refresh(request:Request):
    require_action(request,"refresh")
    return request.app.state.risk.start()

@app.get("/api/models/status")
async def model_status(request:Request):
    return request.app.state.risk.status()


@app.get("/api/models/history")
async def model_history(request:Request):
    risk=request.app.state.risk
    return {"checkpoints":risk.registry.history(risk.current(),risk.clock())}


@app.post("/api/models/rollback/{checkpoint}")
async def rollback(request:Request,checkpoint:str):
    require_action(request,"rollback")
    risk=request.app.state.risk
    if risk.task and not risk.task.done():
        raise HTTPException(409,"Wait for the current refresh to finish.")
    try:
        risk.registry.rollback(checkpoint,risk.current(),risk.clock())
    except (ValueError,KeyError,TypeError):
        raise HTTPException(409,"Checkpoint unavailable for this slot or generation window.")
    return risk.status()


@app.get("/api/risk/forecasts")
async def risk_forecasts(request:Request):
    return await request.app.state.risk.predictions()


@app.get("/api/risk/journal")
async def risk_journal(request:Request,update:bool=False):
    risk=request.app.state.risk
    if update:
        if not risk.reconcile_task or risk.reconcile_task.done():
            risk.reconcile_task=asyncio.create_task(risk.reconcile())
        await asyncio.shield(risk.reconcile_task)
    return risk.registry.journal()


@app.get("/api/risk/year")
async def risk_year(request:Request):
    return await request.app.state.risk.year()


@app.get("/api/risk/research")
async def risk_research():
    return RESEARCH_METRICS

dist=Path(__file__).resolve().parents[1]/"dist"
if (dist/"index.html").is_file():
    app.mount("/",StaticFiles(directory=dist,html=True),name="frontend")

