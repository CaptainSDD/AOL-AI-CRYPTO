import asyncio
import math
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
import numpy as np

import run
from backend import market
from backend.app import stress
from backend.models import MODELS, latest_signal, cutoff, fit_all, H, D

class QuantaraTest(unittest.TestCase):
    def test_score_contributions(self):
        cp=dict(mean=[0]*4,scale=[2]*4,beta=[1,-1,2,0],intercept=.2)
        x=np.array([2,2,1,0])
        result=MODELS["logistic"].predict(x,cp)
        self.assertAlmostEqual(result["score"],1.2)
        self.assertAlmostEqual(result["value"],1/(1+math.exp(-1.2)))
        self.assertEqual(result["signal"],"BUY")
        cp["scale"][0]=0
        with self.assertRaises(ValueError):
            MODELS["ridge"].predict(x,cp)

    def test_history_and_cadence(self):
        t=latest_signal(market.now())
        rows=[dict(t=t-i*H,close=math.exp(-i/10000)) for i in range(721,0,-1)]
        out=MODELS["har"].inputs(rows,t)
        np.testing.assert_allclose(out,[24e-8]*3)
        with self.assertRaises(ValueError):
            MODELS["har"].inputs(rows[1:],t)
        self.assertEqual(latest_signal(t+5000),t)
        self.assertEqual(latest_signal(t+4999),t-8*D)
        self.assertLess(cutoff(t),t)

    def test_minimum_labels(self):
        self.assertEqual(fit_all([],cutoff(latest_signal(market.now()))),{})

    def test_all_product_checkpoint_serializers(self):
        cut=cutoff(latest_signal(market.now()))
        rng=np.random.default_rng(33)
        times=list(range(cut-1200*D,cut,H))
        prices=60000*np.exp(np.cumsum(rng.normal(0,.004,len(times))))
        bars=[{"t":t,"open":float(o),"close":float(p)} for t,o,p in zip(times,prices,prices)]
        cps=fit_all(bars,cut)
        self.assertEqual(set(cps),{"ridge","logistic","har"})
        for name,cp in cps.items():
            self.assertGreaterEqual(cp["rows"],800)
            self.assertLessEqual(cp["lastTrainingSignal"]+8*D+H+5000,cut)
            x=MODELS[name].inputs(bars,cut)
            self.assertTrue(math.isfinite(MODELS[name].predict(x,cp)["value"]))

    def test_risk(self):
        loss,weight=stress(.001,168,70,.01,.25)
        self.assertAlmostEqual(loss,1-math.exp(-3*.0025*math.sqrt(168))*.993)
        self.assertLessEqual(loss*weight,.01+1e-14)
        with self.assertRaises(ValueError):
            stress(float("nan"),168,70,.01,.25)

    def test_cache_outage_and_dedup(self):
        async def verify(directory):
            calls=[]
            async def transport(req):
                calls.append(str(req.url))
                if len(calls)>1:
                    return httpx.Response(429,headers={"Retry-After":"3"})
                await asyncio.sleep(.02)
                return httpx.Response(200,json={"p":123})
            async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
                with patch.object(market,"RUNTIME",Path(directory)):
                    feed=market.PublicMarket(client)
                    args=("https://example.test","/price",{},lambda x:x,0,10000)
                    a,b=await asyncio.gather(feed.get(*args),feed.get(*args))
                    self.assertEqual(len(calls),1)
                    self.assertEqual(a,b)
                    self.assertEqual(a["status"],"snapshot")
                    stale=await feed.get(*args)
                    self.assertEqual(stale["status"],"stale")
                    self.assertEqual(stale["data"],a["data"])
                    await feed.get(*args)
                    self.assertEqual(len(calls),2)
                    feed.db.close()
        with tempfile.TemporaryDirectory() as temp:
            asyncio.run(verify(temp))

    def test_bad_candle_rejected(self):
        with self.assertRaises(ValueError):
            market.candles([[1577836800000,"100","80","90","100","1",1577840399999,"0",1,".5"]],"1h")
