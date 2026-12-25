"""Quantara product RV24 models. The product cohort uses valid spot candles only."""
from datetime import datetime, timezone
import hashlib
import json
import sys

import numpy as np
import scipy
from scipy import sparse
from scipy.optimize import linprog

H = 3_600_000
D = 24 * H
ANCHOR = 1577836800000
FLOOR = 1e-12
FEATURES = ("RV1", "RV7", "RV30")
VERSION = "rv24-spot-product-2"
SCHEMA = hashlib.sha256(b"RV1,RV7,RV30:completed-hourly-close;open:T+1..25;mature:T+26h+5s;spot-only").hexdigest()
METHODS = {"M1": "HAR-OLS", "M0": "RV7", "Q1": "HAR-QR90", "Q0": "B1"}
SPECS = {"M1": "H08", "M0": "H08", "Q1": "Q01", "Q0": "Q01"}
CALENDAR = {"anchor": ANCHOR, "step": 2*D, "readyLag": 6*H, "maxAge": 35*D,
            "decisionLag": 5000, "targetStart": H, "targetEnd": 25*H, "labelMaturity": 26*H+5000}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def slot(clock):
    return ANCHOR + (clock - 5000 - ANCHOR) // (2*D) * (2*D)


def cutoff(t):
    date = datetime.fromtimestamp(t/1000, timezone.utc)
    first = date.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if int(first.timestamp()*1000)+6*H > t+5000:
        first = first.replace(year=first.year-(first.month == 1), month=first.month-1 or 12)
    return int(first.timestamp()*1000)


def window(c):
    date = datetime.fromtimestamp(c/1000, timezone.utc)
    return int(date.replace(year=date.year-3).timestamp()*1000)


def prices(bars, first, count, field):
    values = []
    for i in range(count):
        t = first + i*H
        bar = bars.get(t)
        require(bar is not None and bar["t"] == t and bar["end"] == t+H,
                "Required hourly candles are missing or misaligned.")
        values.append(bar[field])
    a = np.asarray(values, dtype=float)
    require(np.isfinite(a).all() and (a > 0).all(), "Invalid hourly prices.")
    return a


def features(bars, t):
    r = np.diff(np.log(prices(bars, t-721*H, 721, "close")))**2
    return np.array([r[-24:].sum(), r[-168:].sum()/7, r.sum()/30])


def target(bars, t):
    p = prices(bars, t+H, 25, "open")
    return float(np.sum(np.diff(np.log(p))**2))


def training(bars, c):
    samples, labels, times = [], [], []
    for t in range(window(c), c-(26*H+5000)+1, D):
        try:
            x, y = features(bars,t), target(bars,t)
        except ValueError:
            continue
        samples.append(x)
        labels.append(y)
        times.append(t)
    require(len(times)>=800, f"Only {len(times)} complete mature daily labels. At least 800 are required.")
    return np.asarray(samples), np.asarray(labels), np.asarray(times)


def empirical90(a):
    ordered = np.sort(a)
    return float(ordered[(9*len(ordered)+9)//10-1])


def quantile(z, y):
    n, p = z.shape
    scale = y.mean()
    require(np.isfinite(scale) and scale>0, "Invalid training variance scale.")
    ys, tau = y/scale, .9
    eye = sparse.identity(n, format="csr")
    eq = sparse.hstack([sparse.csr_matrix(z),eye,-eye],format="csr")
    cost = np.r_[np.zeros(p),np.full(n,tau),np.full(n,1-tau)]
    result = linprog(cost,A_eq=eq,b_eq=ys,bounds=[(None,None)]*p+[(0,None)]*(2*n),method="highs-ds",
                     options={"presolve":True,"primal_feasibility_tolerance":1e-9,"dual_feasibility_tolerance":1e-9})
    require(result.success and result.status==0 and np.isfinite(result.x).all(), "Quantile solver failed.")
    beta, dual = result.x[:p], result.eqlin.marginals
    residual = ys-z@beta
    primal = np.where(residual>=0,tau*residual,(tau-1)*residual).sum()
    diagnostics = {"gap":float(abs(primal-ys@dual)/max(1,abs(primal))),
                   "dualBounds":float(max(0,(dual-tau).max(),(tau-1-dual).max())),
                   "gradient":float(np.abs(z.T@dual).max()/n)}
    require(max(diagnostics.values())<=1e-7, "Quantile dual certificate failed.")
    return (beta*scale).tolist(), diagnostics


def calculations(x, mean, scale, ols, qr, ratio):
    z = np.r_[1,(np.asarray(x)-mean)/scale]
    raw = {"M1":float(z@ols),"M0":float(x[1]),"Q1":float(z@qr),"Q0":float(x[1]*ratio)}
    require(all(np.isfinite(tuple(raw.values()))), "Non-finite variance forecast.")
    return {k:max(v,FLOOR) for k,v in raw.items()}


def forecast(cp,x):
    m=cp["models"]
    return calculations(x,np.array(cp["mean"]),np.array(cp["scale"]),
                        m["M1"]["coefficients"],m["Q1"]["coefficients"],m["Q0"]["ratio"])


def fit(bars,c,started,clock):
    x,y,t=training(bars,c)
    mean,sd=x.mean(axis=0),x.std(axis=0)
    sd=np.where(sd>0,sd,1.)
    z=np.column_stack([np.ones(len(x)),(x-mean)/sd])
    ols,_,rank,_=np.linalg.lstsq(z,y,rcond=None)
    require(rank==4,"HAR design matrix is rank deficient.")
    qr,certificate=quantile(z,y)
    params={"M1":{"coefficients":ols.tolist(),"solver":"OLS full rank"},
            "M0":{"solver":"RV7 persistence"},
            "Q1":{"coefficients":qr,"solver":"HiGHS dual simplex","certificate":certificate},
            "Q0":{"ratio":empirical90(y/np.maximum(x[:,1],FLOOR)),"solver":"Inverse empirical CDF"}}
    for k,item in params.items():
        item.update(model=k,version=VERSION,reference=SPECS[k])
    done=clock()
    cp=dict(version=VERSION,schema=SCHEMA,calendar=CALENDAR,cutoff=c,nominalReady=c+6*H,
            startedAt=started,completedAt=done,createdAt=done,windowStart=window(c),rows=len(t),
            latestLabel=int(t[-1])+26*H+5000,features=list(FEATURES),mean=mean.tolist(),scale=sd.tolist(),
            digest=hashlib.sha256(np.column_stack((t,x,y)).astype("<f8").tobytes()).hexdigest(),
            models=params,source="Binance spot BTCUSDT hourly",cohort="Spot completeness only",
            runtime={"python":sys.version.split()[0],"numpy":np.__version__,"scipy":scipy.__version__})
    validate(cp)
    return cp


def validate(cp):
    require(cp["version"]==VERSION and cp["schema"]==SCHEMA and cp["features"]==list(FEATURES)
            and cp["calendar"]==CALENDAR and set(cp["models"])==set(METHODS), "Incompatible or incomplete bundle.")
    require(cp["rows"]>=800 and cp["windowStart"]==window(cp["cutoff"])
            and cp["nominalReady"]==cp["cutoff"]+6*H
            and cp["windowStart"]<=cp["latestLabel"]<=cp["cutoff"]<=cp["startedAt"]<=cp["completedAt"]<=cp["createdAt"],
            "Invalid checkpoint timeline or mature label count.")
    data=cp["models"]
    for k,m in data.items():
        require(m["model"]==k and m["version"]==VERSION and m["reference"]==SPECS[k],"Incompatible model metadata.")
    for key,n in ((cp["mean"],3),(cp["scale"],3),(data["M1"]["coefficients"],4),(data["Q1"]["coefficients"],4)):
        require(np.asarray(key).shape==(n,) and np.isfinite(key).all(),"Invalid checkpoint parameters.")
    cert=data["Q1"]["certificate"]
    require(min(cp["scale"])>0 and np.isfinite(data["Q0"]["ratio"]) and data["Q0"]["ratio"]>=0 and
            set(cert)=={"gap","dualBounds","gradient"} and all(0<=v<=1e-7 for v in cert.values()),
            "Invalid scaling or solver certificate.")
    forecast(cp,cp["mean"])
    json.dumps(cp,allow_nan=False)
