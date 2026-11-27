"""Data engineering: validation, cleaning, gap alignment, resampling, and Parquet IO."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from .config import PANDAS_FREQ_MAP, TIMEFRAME_MINUTES


def clean_and_validate_ohlcv(
    df: pd.DataFrame,
    interval: str,
    fill_gaps: bool = True,
) -> tuple[pd.DataFrame, dict]:
    """Validate OHLCV & order-flow invariants, align timestamps, and report quality metrics."""
    if df.empty:
        raise ValueError(f"Empty DataFrame passed for interval={interval}")

    work = df.copy()
    raw_rows = len(work)

    if "timestamp" not in work.columns:
        work["timestamp"] = pd.to_datetime(work["open_time"], unit="ms", utc=True)
    else:
        work["timestamp"] = pd.to_datetime(work["timestamp"], utc=True)

    if "close_time" in work.columns and not pd.api.types.is_datetime64_any_dtype(
        work["close_time"]
    ):
        work["close_timestamp"] = pd.to_datetime(work["close_time"], unit="ms", utc=True)

    numeric_cols = [
        "open",
        "high",
        "low",
        "close",
        "volume",
        "quote_volume",
        "taker_buy_base",
        "taker_buy_quote",
    ]
    for col in numeric_cols:
        if col in work.columns:
            work[col] = pd.to_numeric(work[col], errors="coerce").astype("float64")
    if "num_trades" in work.columns:
        work["num_trades"] = (
            pd.to_numeric(work["num_trades"], errors="coerce").fillna(0).astype("int64")
        )
    else:
        work["num_trades"] = 0

    work = work.dropna(subset=["timestamp", "open", "high", "low", "close", "volume"]).copy()

    # Validate strict price & volume invariants BEFORE deduplication so corrupt duplicates never overwrite valid candles
    positive_mask = (
        (work["open"] > 0.0)
        & (work["high"] > 0.0)
        & (work["low"] > 0.0)
        & (work["close"] > 0.0)
        & (work["volume"] >= 0.0)
    )
    # Allow tiny floating rounding (1e-6) in OHLC envelope; drop truly corrupt candles
    oc_max = np.maximum(work["open"], work["close"])
    oc_min = np.minimum(work["open"], work["close"])
    envelope_mask = (work["high"] >= oc_max - 1e-6) & (work["low"] <= oc_min + 1e-6)
    valid_mask = positive_mask & envelope_mask
    invalid_rows_removed = int((~valid_mask).sum())
    work = work.loc[valid_mask].copy()

    work = work.sort_values("timestamp", kind="mergesort")
    before_dedup = len(work)
    work = work.drop_duplicates(subset=["timestamp"], keep="last").reset_index(drop=True)
    duplicates_removed = before_dedup - len(work)

    work["high"] = np.maximum(work["high"], np.maximum(work["open"], work["close"]))
    work["low"] = np.minimum(work["low"], np.minimum(work["open"], work["close"]))
    if "quote_volume" in work.columns:
        work["quote_volume"] = np.maximum(work["quote_volume"], 0.0)
    if "taker_buy_base" in work.columns:
        work["taker_buy_base"] = np.clip(work["taker_buy_base"], 0.0, work["volume"])
    if "taker_buy_quote" in work.columns and "quote_volume" in work.columns:
        work["taker_buy_quote"] = np.clip(
            work["taker_buy_quote"], 0.0, work["quote_volume"]
        )

    # Gap analysis prior to optional grid reindex
    expected_delta = pd.Timedelta(minutes=TIMEFRAME_MINUTES[interval])
    diffs = work["timestamp"].diff()
    gap_mask = diffs > expected_delta
    gap_count = int(gap_mask.sum())
    max_gap_minutes = (
        float((diffs[gap_mask] - expected_delta).max().total_seconds() / 60.0)
        if gap_count > 0
        else 0.0
    )

    imputed_bars = 0
    if fill_gaps and len(work) > 1:
        freq = PANDAS_FREQ_MAP[interval]
        full_grid = pd.date_range(
            start=work["timestamp"].min(),
            end=work["timestamp"].max(),
            freq=freq,
            tz="UTC",
        )
        work = work.set_index("timestamp")
        missing_mask = ~full_grid.isin(work.index)
        imputed_bars = int(missing_mask.sum())

        reindexed = work.reindex(full_grid)
        reindexed.index.name = "timestamp"
        reindexed["is_imputed"] = missing_mask

        if imputed_bars > 0:
            reindexed["close"] = reindexed["close"].ffill()
            for col in ("open", "high", "low"):
                reindexed.loc[missing_mask, col] = reindexed.loc[missing_mask, "close"]
            for col in ("volume", "quote_volume", "taker_buy_base", "taker_buy_quote"):
                if col in reindexed.columns:
                    reindexed.loc[missing_mask, col] = 0.0
            reindexed.loc[missing_mask, "num_trades"] = 0
            if "open_time" in reindexed.columns:
                reindexed["open_time"] = (
                    reindexed.index.astype("int64") // 10**6
                ).astype("int64")
            if "close_time" in reindexed.columns:
                reindexed["close_time"] = (
                    reindexed["open_time"]
                    + TIMEFRAME_MINUTES[interval] * 60 * 1000
                    - 1
                ).astype("int64")

        reindexed["num_trades"] = reindexed["num_trades"].astype("int64")
        work = reindexed.reset_index()
    else:
        work["is_imputed"] = False
        work = work.reset_index(drop=True)

    # Ensure strictly monotonic timestamp order
    assert work["timestamp"].is_monotonic_increasing, "Timestamps must be strictly sorted"
    assert work["timestamp"].is_unique, "Duplicate timestamps remain after cleaning"

    clean_rows = len(work)
    report = {
        "interval": interval,
        "raw_rows": int(raw_rows),
        "clean_rows": int(clean_rows),
        "duplicates_removed": int(duplicates_removed),
        "invalid_rows_removed": int(invalid_rows_removed),
        "gap_count": int(gap_count),
        "imputed_bars": int(imputed_bars),
        "missing_pct": float(100.0 * imputed_bars / clean_rows) if clean_rows > 0 else 0.0,
        "max_gap_minutes": float(max_gap_minutes),
        "start_utc": str(work["timestamp"].iloc[0]),
        "end_utc": str(work["timestamp"].iloc[-1]),
    }
    return work, report


def resample_ohlcv(df: pd.DataFrame, target_interval: str) -> pd.DataFrame:
    """Causally resample clean lower-timeframe OHLCV data to a higher timeframe."""
    freq = PANDAS_FREQ_MAP[target_interval]
    work = df.copy()
    work["timestamp"] = pd.to_datetime(work["timestamp"], utc=True)
    work = work.set_index("timestamp").sort_index()

    agg_spec = {
        "open": "first",
        "high": "max",
        "low": "min",
        "close": "last",
        "volume": "sum",
        "quote_volume": "sum",
        "num_trades": "sum",
        "taker_buy_base": "sum",
        "taker_buy_quote": "sum",
    }
    available = {k: v for k, v in agg_spec.items() if k in work.columns}
    resampled = work.resample(freq, label="left", closed="left").agg(available)
    resampled = resampled.dropna(subset=["open", "high", "low", "close"]).reset_index()
    resampled["is_imputed"] = False
    return resampled


def save_parquet(df: pd.DataFrame, path: str | Path) -> Path:
    """Save DataFrame cleanly to Parquet creating parent directories as needed."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out_path, index=False)
    return out_path


def load_parquet(path: str | Path) -> pd.DataFrame:
    """Load Parquet DataFrame and ensure UTC timestamp dtype."""
    df = pd.read_parquet(path)
    if "timestamp" in df.columns:
        df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    return df
