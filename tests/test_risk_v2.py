import asyncio
import csv
from datetime import datetime
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import httpx
import numpy as np

import run
from backend import risk_models as m
from backend import risk_service as service
from backend.app import app


def stamp(text):
    return int(datetime.fromisoformat(text.replace("Z","+00:00")).timestamp()*1000)


T=stamp("2024-10-02T00:00:00Z")
C=m.cutoff(T)


def candles(start,end):
    rng=np.random.default_rng(123)
    days=np.arange(start,end,m.H)
    log_price=np.cumsum(rng.normal(0,.004,len(days)))
    return {int(t):dict(t=int(t),end=int(t)+m.H,open=float(np.exp(p)),close=float(np.exp(p+.001)))
            for t,p in zip(days,log_price)}


class Feed:
    def __init__(self,rows,clock):
        self.rows=rows
        self.clock=clock
        self.missing=False

    async def bars(self,interval,limit,startTime,endTime):
        return {"data":None if self.missing else [self.rows[t] for t in range(startTime,endTime+1,m.H)
                                                  if t in self.rows],
                "receivedAt":self.clock(),"status":"snapshot"}


class RiskV2(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        chunk=1000*m.H
        begin=(m.window(C)-721*m.H)//chunk*chunk
        cls.rows=candles(begin,T+27*m.H)
        cls.cp=m.fit(cls.rows,C,T,lambda:T+6000)

    def setUp(self):
        self.directory=tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root=Path(self.directory.name)
        self.clock=T+10000
        self.feed=Feed(self.rows,lambda:self.clock)
        self.risk=service.RiskService(self.feed,self.root/"risk.sqlite3",lambda:self.clock)

    def test_feature_target_and_maturity(self):
        rows={t:dict(t=t,end=t+m.H,open=np.exp((t-T)/m.H*.001),close=np.exp((t-T)/m.H*.002))
              for t in range(T-721*m.H,T+26*m.H,m.H)}
        np.testing.assert_allclose(m.features(rows,T),[24*.002**2]*3)
        self.assertAlmostEqual(m.target(rows,T),24*.001**2)
        del rows[T-m.H]
        with self.assertRaises(ValueError):
            m.features(rows,T)
        with self.assertRaises(ValueError):
            m.training(rows,C)
        self.assertLessEqual(self.cp["latestLabel"],C)
        self.assertGreaterEqual(self.cp["rows"],800)
        self.assertEqual(m.slot(T+4999),T-2*m.D)
        self.assertEqual(m.slot(T+5000),T)
        self.assertEqual(m.empirical90(np.arange(10)),8.)
        self.assertLessEqual(max(self.cp["models"]["Q1"]["certificate"].values()),1e-7)
        baseline=m.training(self.rows,C)
        changed={k:{**v,"open":v["open"]*99,"close":v["close"]*99} if k>=C else v
                 for k,v in self.rows.items()}
        for actual,expected in zip(m.training(changed,C),baseline):
            np.testing.assert_array_equal(actual,expected)

    def test_atomic_promotion_and_rollback(self):
        legacy=self.root/"product-checkpoints.json"
        legacy.write_text('{"legacy":"original"}')
        old=self.risk.registry.activate(self.cp,T+9000)
        newer=self.risk.registry.activate(self.cp,T+9500)
        broken={**self.cp,"models":dict(M1=self.cp["models"]["M1"])}
        with self.assertRaises(ValueError):
            self.risk.registry.activate(broken,T+9600)
        self.assertEqual(self.risk.registry.active()["id"],newer)
        self.risk.registry.rollback(old,T,self.clock)
        self.assertEqual(self.risk.registry.active()["id"],old)
        self.assertEqual(legacy.read_text(),'{"legacy":"original"}')
        with self.assertRaises(ValueError):
            self.risk.registry.rollback(newer,T,self.clock+m.H)
        self.assertFalse(self.risk.registry.eligible(self.risk.registry.active(),T+36*m.D,self.clock+36*m.D))
        self.assertFalse(self.risk.registry.eligible(self.risk.registry.active(),T,T+5000))

    async def test_refresh_isolated_and_failed_fit(self):
        self.feed.missing=True
        self.risk.start()
        active_job=self.risk.task
        self.risk.start()
        self.assertIs(active_job,self.risk.task)
        await active_job
        self.assertEqual(self.risk.job["status"],"unavailable")
        self.assertIsNone(self.risk.registry.active())
        self.feed.missing=False
        self.risk.start()
        await self.risk.task
        before=self.risk.registry.active()
        self.assertEqual(set(before["models"]),set(m.METHODS))
        self.risk.start()
        await self.risk.task
        self.assertEqual(len(self.risk.registry.history(T,self.clock)),1)
        self.clock+=32*m.D
        with patch.object(self.risk,"bars",return_value=(self.rows,self.clock)), patch.object(
                m,"fit",return_value={**before,"models":{}}) as fit:
            self.risk.start()
            await self.risk.task
            fit.assert_called_once()
        self.assertEqual(self.risk.job["status"],"unavailable")
        self.assertEqual(self.risk.registry.active()["id"],before["id"])
        self.feed.missing=True
        self.risk.start()
        await self.risk.task
        self.assertEqual(self.risk.registry.active()["id"],before["id"])
        self.assertEqual((await self.risk.predictions())["status"],"unavailable")

    async def test_journal_immutability_and_reconciliation(self):
        self.risk.registry.activate(self.cp,T+9000)
        a,b=await asyncio.gather(self.risk.predictions(),self.risk.predictions())
        self.assertEqual(a,b)
        self.assertTrue(all(r["eligible"] for r in a["records"]))
        self.assertEqual(self.risk.registry.journal()["forecasts"],dict(scored=0,waiting=1,late=0,missing=0))
        self.clock=T+26*m.H+5000
        self.feed.missing=True
        await self.risk.reconcile()
        self.assertEqual(self.risk.registry.journal()["missing"],4)
        self.assertEqual(self.risk.registry.journal()["forecasts"],dict(scored=0,waiting=0,late=0,missing=1))
        self.feed.missing=False
        await self.risk.reconcile()
        j=self.risk.registry.journal()
        self.assertEqual(j["matured"],4)
        self.assertEqual(j["forecasts"],dict(scored=1,waiting=0,late=0,missing=0))
        self.assertEqual(j["metrics"]["M1"]["n"],1)
        self.assertAlmostEqual(j["records"][0]["actual"],m.target(self.rows,T))
        self.risk.registry.outcome(T,"ready",1.,self.clock)
        self.assertEqual(self.risk.registry.journal(),j)
        self.assertEqual((await self.risk.predictions())["records"],a["records"])

    async def test_late_forecast_excluded(self):
        self.clock=T+m.H
        late={**self.cp,"completedAt":self.clock,"createdAt":self.clock}
        self.risk.registry.activate(late,self.clock)
        forecasts=await self.risk.predictions()
        self.assertEqual(len(forecasts["records"]),4)
        self.assertFalse(any(r["eligible"] for r in forecasts["records"]))
        self.assertEqual(self.risk.registry.journal()["excluded"],4)
        self.assertEqual(self.risk.registry.journal()["forecasts"],dict(scored=0,waiting=0,late=1,missing=0))

    async def test_next_month_model_waits_for_its_first_slot(self):
        """October's model keeps serving 31 October while November's, trained on 1 November, waits for 2 November."""
        first=stamp("2024-11-01T00:00:00Z")
        serving=T+(first-T)//(2*m.D)*2*m.D
        opens=serving+2*m.D
        self.assertEqual((m.cutoff(serving),m.cutoff(opens)),(C,first))
        chunk=1000*m.H
        self.feed.rows=candles((m.window(first)-721*m.H)//chunk*chunk,opens+27*m.H)
        self.risk.registry.activate(self.cp,T+9000)
        old=self.risk.registry.active()["id"]

        self.clock=first+5*m.H
        self.assertIsNone(self.risk.due())
        self.assertEqual(self.risk.upcoming(),dict(slot=opens,ready=False,staged=False,trainableAt=first+6*m.H))
        served=await self.risk.predictions()
        self.assertEqual(served["status"],"ready")
        self.assertFalse(served["next"]["ready"])
        self.assertNotIn("next",served["records"][0])

        self.clock=first+6*m.H
        self.assertEqual(self.risk.due(),opens)
        self.risk.start()
        await self.risk.task
        self.assertEqual(self.risk.job["stage"],"Complete bundle staged for the next month")
        self.assertIsNone(self.risk.due())
        self.assertEqual(self.risk.upcoming(),dict(slot=opens,ready=True,staged=True,trainableAt=first+6*m.H))
        self.assertEqual(self.risk.registry.active()["id"],old)
        self.assertEqual((await self.risk.predictions())["records"],served["records"])

        self.clock=opens+6000
        issued=await self.risk.predictions()
        self.assertEqual(issued["status"],"ready")
        self.assertTrue(all(r["eligible"] and r["cutoff"]==first for r in issued["records"]))
        self.assertEqual(self.risk.registry.active()["promotedAt"],self.clock)
        self.assertFalse(self.risk.upcoming()["staged"])

    async def test_tend_retrains_only_after_a_first_training(self):
        async def once():
            keeper=asyncio.create_task(self.risk.tend(pause=3600))
            await asyncio.sleep(0)
            keeper.cancel()
            await asyncio.gather(keeper,return_exceptions=True)
        with patch.object(self.risk,"start") as start:
            await once()
            start.assert_not_called()
            self.risk.registry.activate(self.cp,T+9000)
            await once()
            start.assert_not_called()
            self.clock=stamp("2024-11-05T00:00:00Z")
            await once()
            start.assert_called_once()

    async def test_tend_issues_the_forecast_inside_its_window_only(self):
        async def once():
            keeper=asyncio.create_task(self.risk.tend(pause=3600))
            for _ in range(50):
                await asyncio.sleep(0)
            keeper.cancel()
            await asyncio.gather(keeper,return_exceptions=True)
        self.risk.registry.activate(self.cp,T+9000)
        cp=self.risk.registry.active()["id"]
        self.clock=T+m.H
        await once()
        self.assertEqual(self.risk.registry.for_slot(T,cp),[])
        self.clock=T+20*60000
        await once()
        issued=self.risk.registry.for_slot(T,cp)
        self.assertEqual({r["classification"] for r in issued},{"prospective"})

    async def test_past_year_yardstick(self):
        self.clock=T+26*m.H+5000
        year=await self.risk.year()
        self.assertEqual((year["status"],len(year["values"]),year["last"]),("ready",365,T))
        self.assertEqual(year["values"],sorted(year["values"]))
        self.assertIn(round(m.target(self.rows,T)**.5,6),year["values"])
        self.assertEqual((len(year["weeks"]),year["weeks"]),(359,sorted(year["weeks"])))
        self.assertIn(round((sum(m.target(self.rows,T-i*m.D) for i in range(7))/7)**.5,6),year["weeks"])
        self.assertIs(await self.risk.year(),year)
        self.feed.missing=True
        self.clock+=m.D
        self.assertEqual((await self.risk.year())["status"],"unavailable")

    async def test_past_year_weeks_skip_missing_days(self):
        self.clock=T+26*m.H+5000
        target=m.target
        def gap(bars,t):
            if t==T-100*m.D:
                raise ValueError("Required hourly candles are missing or misaligned.")
            return target(bars,t)
        with patch.object(service.model,"target",gap):
            year=await self.risk.year()
        self.assertEqual((len(year["values"]),len(year["weeks"])),(364,352))

    async def test_api_same_origin_and_status(self):
        with patch.object(app.state,"risk",self.risk,create=True):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url="http://localhost") as client:
                response=await client.get("/api/risk/forecasts")
                self.assertEqual(response.json()["status"],"unavailable")
                self.assertEqual((await client.post("/api/models/refresh")).status_code,403)
                headers={"x-quantara-action":"refresh","origin":"https://example.test"}
                self.assertEqual((await client.post("/api/models/refresh",headers=headers)).status_code,403)
                self.assertEqual((await client.get("/api/models/history")).json(),{"checkpoints":[]})
                self.assertEqual((await client.get("/api/risk/research")).json()["panels"][0]["metrics"]["Q1"]["exceedance_n"],29)


class ArchiveParity(unittest.TestCase):
    def test_archive_checkpoint_predictions(self):
        research=Path(__file__).resolve().parents[2]/"research"
        h=research/"h08_volatility_benchmark_20261127"
        q=research/"q01_conditional_quantile_rv_20261128"
        if not (h/"CHECKPOINTS_H08.json").exists() or not (q/"CHECKPOINTS.json").exists():
            self.skipTest("Optional private archives are absent from this installation.")
        old={r["cutoff"]:r for r in json.loads((h/"CHECKPOINTS_H08.json").read_text())}
        qr={r["cutoff"]:r for r in json.loads((q/"CHECKPOINTS.json").read_text()) if r["panel"]=="A"}
        with (q/"FORECASTS_AND_ACTUALS.csv").open(newline="") as file:
            rows=[r for r in csv.DictReader(file) if r["panel"]=="A" and r["status"]=="FORECASTS_READY"]
        self.assertEqual(len(rows),364)
        project=research.parent
        source=project/"data/canonical/btc_usdt_1h_2017-08_to_2026-09.csv"
        selected=rows[::31]
        timestamps=[stamp(r["decision"]) for r in selected]
        desired={t for decision in timestamps for t in range(decision-721*m.H,decision+26*m.H,m.H)}
        archive={}
        if source.exists():
            with source.open(newline="") as f:
                for row in csv.DictReader(f):
                    t=int(row["open_time"])
                    if t in desired:
                        archive[t]=dict(t=t,end=t+m.H,open=float(row["open"]),close=float(row["close"]))
        for r in selected:
            key=r["checkpoint"]
            a,b=old[key],qr[key]
            x=np.array([float(r[f+"_raw"]) for f in m.FEATURES])
            if archive:
                t=stamp(r["decision"])
                np.testing.assert_allclose(m.features(archive,t),x,rtol=1e-11,atol=1e-15)
                self.assertAlmostEqual(m.target(archive,t),float(r["actual_variance"]),places=14)
            actual=m.calculations(x,np.array(b["feature_mean"]),np.array(b["feature_scale"]),
                a["har_coefficients"],b["qr_standardized_coefficients"],b["b1_training_ratio_quantile"])
            np.testing.assert_allclose([actual[k] for k in m.METHODS],
                [float(r[k]) for k in ("har_ols_context","RV7_raw","QR90","B1")],rtol=1e-12,atol=1e-15)
