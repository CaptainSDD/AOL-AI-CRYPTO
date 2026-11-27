"""Market data collection via Binance Vision archives, REST API, and WebSockets."""

from __future__ import annotations

import asyncio
import io
import json
import time
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterable

import numpy as np
import pandas as pd
import requests

from .config import TIMEFRAME_MINUTES

BINANCE_KLINE_COLS = [
    "open_time",
    "open",
    "high",
    "low",
    "close",
    "volume",
    "close_time",
    "quote_volume",
    "num_trades",
    "taker_buy_base",
    "taker_buy_quote",
    "ignore",
]

BINANCE_REST_BASE = "https://api.binance.com"
BINANCE_VISION_BASE = "https://data.binance.vision/data/spot/monthly/klines"


def normalize_binance_timestamp_ms(series: pd.Series) -> pd.Series:
    """Normalize Binance timestamps from mixed ms (13-digit) and us (16-digit) to ms."""
    ts = pd.to_numeric(series, errors="coerce").fillna(-1).astype("int64")
    normalized = np.where(ts >= 10**14, ts // 1000, ts)
    return pd.Series(normalized, index=series.index, dtype="int64")


def _coerce_kline_df(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Standardize raw Binance kline table columns, dtypes, and ms timestamps."""
    df = raw_df.copy()
    df.columns = BINANCE_KLINE_COLS[: len(df.columns)]
    # Drop header row if a CSV archive included column names
    df = df[pd.to_numeric(df["open_time"], errors="coerce").notna()].copy()
    df["open_time"] = normalize_binance_timestamp_ms(df["open_time"])
    df["close_time"] = normalize_binance_timestamp_ms(df["close_time"])

    float_cols = [
        "open",
        "high",
        "low",
        "close",
        "volume",
        "quote_volume",
        "taker_buy_base",
        "taker_buy_quote",
    ]
    for col in float_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce").astype("float64")
    df["num_trades"] = pd.to_numeric(df["num_trades"], errors="coerce").fillna(0).astype("int64")
    if "ignore" in df.columns:
        df = df.drop(columns=["ignore"])
    return df.reset_index(drop=True)


def download_binance_vision_monthly(
    symbol: str,
    interval: str,
    year: int,
    month: int,
    session: requests.Session | None = None,
    timeout: int = 30,
) -> pd.DataFrame | None:
    """Download one monthly kline archive from data.binance.vision (returns None on 404)."""
    sess = session or requests.Session()
    url = (
        f"{BINANCE_VISION_BASE}/{symbol.upper()}/{interval}/"
        f"{symbol.upper()}-{interval}-{year}-{month:02d}.zip"
    )
    resp = sess.get(url, timeout=timeout)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()

    with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
        csv_names = [n for n in zf.namelist() if n.endswith(".csv")]
        if not csv_names:
            return None
        with zf.open(csv_names[0]) as fh:
            raw_df = pd.read_csv(fh, header=None, names=BINANCE_KLINE_COLS, low_memory=False)
    return _coerce_kline_df(raw_df)


def fetch_binance_rest_klines(
    symbol: str,
    interval: str,
    start_ms: int,
    end_ms: int | None = None,
    limit: int = 1000,
    session: requests.Session | None = None,
    max_retries: int = 4,
) -> pd.DataFrame:
    """Paginate Binance REST /api/v3/klines from start_ms up to end_ms."""
    sess = session or requests.Session()
    interval_ms = TIMEFRAME_MINUTES[interval] * 60 * 1000
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    final_end_ms = end_ms if end_ms is not None else now_ms

    all_rows: list[list] = []
    cursor = int(start_ms)
    endpoint = f"{BINANCE_REST_BASE}/api/v3/klines"

    while cursor <= final_end_ms:
        params = {
            "symbol": symbol.upper(),
            "interval": interval,
            "startTime": cursor,
            "endTime": final_end_ms,
            "limit": limit,
        }
        payload = None
        for attempt in range(max_retries):
            try:
                resp = sess.get(endpoint, params=params, timeout=20)
                if resp.status_code == 429:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                resp.raise_for_status()
                payload = resp.json()
                break
            except requests.RequestException:
                if attempt == max_retries - 1:
                    raise
                time.sleep(0.8 * (attempt + 1))

        if not payload:
            break
        all_rows.extend(payload)
        last_open_ms = int(payload[-1][0])
        next_cursor = last_open_ms + interval_ms
        if next_cursor <= cursor or len(payload) < limit:
            break
        cursor = next_cursor
        time.sleep(0.05)

    if not all_rows:
        return pd.DataFrame(columns=[c for c in BINANCE_KLINE_COLS if c != "ignore"])

    raw_df = pd.DataFrame(all_rows, columns=BINANCE_KLINE_COLS)
    return _coerce_kline_df(raw_df)


def fetch_binance_orderbook_and_trades(
    symbol: str = "BTCUSDT",
    trade_limit: int = 500,
    session: requests.Session | None = None,
) -> dict:
    """Fetch live top-of-book spread and recent aggregated trades from Binance REST."""
    sess = session or requests.Session()
    sym = symbol.upper()

    book_resp = sess.get(
        f"{BINANCE_REST_BASE}/api/v3/ticker/bookTicker",
        params={"symbol": sym},
        timeout=10,
    )
    book_resp.raise_for_status()
    book = book_resp.json()

    bid = float(book["bidPrice"])
    ask = float(book["askPrice"])
    mid = 0.5 * (bid + ask)
    spread_bps = ((ask - bid) / mid) * 10000.0 if mid > 0 else 0.0

    trades_resp = sess.get(
        f"{BINANCE_REST_BASE}/api/v3/aggTrades",
        params={"symbol": sym, "limit": trade_limit},
        timeout=10,
    )
    trades_resp.raise_for_status()
    trades = trades_resp.json()

    total_qty = 0.0
    taker_buy_qty = 0.0
    quote_vol = 0.0
    for tr in trades:
        qty = float(tr["q"])
        px = float(tr["p"])
        total_qty += qty
        quote_vol += qty * px
        # m=True means buyer is market maker -> taker was seller; m=False -> taker was buyer
        if not bool(tr["m"]):
            taker_buy_qty += qty

    taker_buy_ratio = taker_buy_qty / total_qty if total_qty > 0 else 0.5
    dt_sec = (
        (int(trades[-1]["T"]) - int(trades[0]["T"])) / 1000.0
        if len(trades) >= 2
        else 0.0
    )

    return {
        "symbol": sym,
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
        "bid_price": bid,
        "ask_price": ask,
        "bid_qty": float(book["bidQty"]),
        "ask_qty": float(book["askQty"]),
        "mid_price": mid,
        "spread_bps": spread_bps,
        "half_spread_bps": 0.5 * spread_bps,
        "recent_trade_count": len(trades),
        "recent_total_qty": total_qty,
        "recent_taker_buy_qty": taker_buy_qty,
        "recent_taker_buy_ratio": taker_buy_ratio,
        "recent_order_flow_imbalance": 2.0 * taker_buy_ratio - 1.0,
        "recent_vwap": quote_vol / total_qty if total_qty > 0 else mid,
        "trade_window_seconds": dt_sec,
    }


def _iter_year_months(start_dt: datetime, end_dt: datetime) -> list[tuple[int, int]]:
    months: list[tuple[int, int]] = []
    year, month = start_dt.year, start_dt.month
    while (year, month) <= (end_dt.year, end_dt.month):
        months.append((year, month))
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1
    return months


def collect_historical_klines(
    symbol: str,
    interval: str,
    months: int,
    raw_dir: str | Path,
    force_refresh: bool = False,
) -> pd.DataFrame:
    """Collect multi-month historical OHLCV from Binance Vision + REST tail with caching."""
    raw_path = Path(raw_dir)
    raw_path.mkdir(parents=True, exist_ok=True)
    cache_file = raw_path / f"{symbol.lower()}_{interval}_raw.parquet"

    now_utc = datetime.now(timezone.utc)
    now_ms = int(now_utc.timestamp() * 1000)
    interval_ms = TIMEFRAME_MINUTES[interval] * 60 * 1000
    target_start_dt = now_utc - timedelta(days=int(round(months * 30.5)))
    target_start_ms = int(target_start_dt.timestamp() * 1000)

    sess = requests.Session()
    chunks: list[pd.DataFrame] = []

    if cache_file.exists() and not force_refresh:
        cached = pd.read_parquet(cache_file)
        if not cached.empty:
            chunks.append(cached)
            last_open_ms = int(cached["open_time"].max())
            tail_start = max(target_start_ms, last_open_ms + interval_ms)
            if tail_start < now_ms - interval_ms:
                tail_df = fetch_binance_rest_klines(
                    symbol=symbol,
                    interval=interval,
                    start_ms=tail_start,
                    end_ms=now_ms,
                    session=sess,
                )
                if not tail_df.empty:
                    chunks.append(tail_df)
    else:
        for yr, mo in _iter_year_months(target_start_dt, now_utc):
            mdf = download_binance_vision_monthly(symbol, interval, yr, mo, session=sess)
            if mdf is not None and not mdf.empty:
                chunks.append(mdf)

        if chunks:
            max_vision_ms = int(max(c["open_time"].max() for c in chunks))
            rest_start_ms = max_vision_ms + interval_ms
        else:
            rest_start_ms = target_start_ms

        if rest_start_ms < now_ms:
            rest_df = fetch_binance_rest_klines(
                symbol=symbol,
                interval=interval,
                start_ms=rest_start_ms,
                end_ms=now_ms,
                session=sess,
            )
            if not rest_df.empty:
                chunks.append(rest_df)

    if not chunks:
        return pd.DataFrame(columns=[c for c in BINANCE_KLINE_COLS if c != "ignore"])

    combined = pd.concat(chunks, ignore_index=True)
    combined = combined.sort_values("open_time").drop_duplicates(
        subset=["open_time"], keep="last"
    )
    # Trim strictly to requested lookback & closed candles only
    combined = combined[
        (combined["open_time"] >= target_start_ms) & (combined["close_time"] <= now_ms)
    ].reset_index(drop=True)

    combined.to_parquet(cache_file, index=False)
    return combined


async def stream_binance_websocket(
    symbol: str = "btcusdt",
    intervals: Iterable[str] = ("5m", "15m", "1h", "4h"),
    max_messages: int = 12,
    timeout_sec: float = 12.0,
) -> list[dict]:
    """Capture live klines, aggTrades, and bookTicker events from Binance WebSocket."""
    import websockets

    sym = symbol.lower()
    streams = [f"{sym}@kline_{tf}" for tf in intervals] + [
        f"{sym}@aggTrade",
        f"{sym}@bookTicker",
    ]
    uri = f"wss://stream.binance.com:9443/stream?streams={'/'.join(streams)}"
    events: list[dict] = []

    try:
        async with websockets.connect(uri, open_timeout=8) as ws:
            deadline = asyncio.get_running_loop().time() + timeout_sec
            while len(events) < max_messages:
                remaining = deadline - asyncio.get_running_loop().time()
                if remaining <= 0:
                    break
                raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
                msg = json.loads(raw)
                stream = msg.get("stream", "")
                data = msg.get("data", {})

                if "@kline_" in stream and "k" in data:
                    k = data["k"]
                    events.append(
                        {
                            "type": "kline",
                            "interval": k["i"],
                            "open_time_ms": int(k["t"]),
                            "close_price": float(k["c"]),
                            "volume": float(k["v"]),
                            "taker_buy_vol": float(k["V"]),
                            "num_trades": int(k["n"]),
                            "is_closed": bool(k["x"]),
                        }
                    )
                elif "@aggTrade" in stream:
                    events.append(
                        {
                            "type": "aggTrade",
                            "trade_time_ms": int(data["T"]),
                            "price": float(data["p"]),
                            "qty": float(data["q"]),
                            "taker_side": "SELL" if bool(data["m"]) else "BUY",
                        }
                    )
                elif "@bookTicker" in stream:
                    bid = float(data["b"])
                    ask = float(data["a"])
                    mid = 0.5 * (bid + ask)
                    events.append(
                        {
                            "type": "bookTicker",
                            "bid_price": bid,
                            "ask_price": ask,
                            "spread_bps": ((ask - bid) / mid) * 10000.0 if mid > 0 else 0.0,
                        }
                    )
    except Exception as exc:
        events.append({"type": "error", "message": str(exc)})

    return events
