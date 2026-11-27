"""Causal feature engineering (30 features across 7 categories) and forward targets."""

from __future__ import annotations

import numpy as np
import pandas as pd

from .config import TIMEFRAME_MINUTES

FEATURE_GROUPS: dict[str, list[str]] = {
    "momentum": [
        "ret_1bar",
        "ret_1h",
        "ret_4h",
        "ret_24h",
        "roc_accel",
    ],
    "trend": [
        "ema20_dist",
        "ema50_dist",
        "ema20_50_spread",
        "ema20_slope",
        "ema50_slope",
    ],
    "volatility": [
        "atr14_pct",
        "rv_1h",
        "rv_4h",
        "rv_24h",
        "hl_range_pct",
    ],
    "volume": [
        "vol_change_1",
        "vol_zscore_24h",
        "vol_ratio_4h_24h",
        "quote_vol_zscore_24h",
    ],
    "market_flow": [
        "taker_buy_ratio",
        "taker_buy_ratio_ma4",
        "order_flow_imbalance",
        "trade_count_zscore_24h",
    ],
    "market_regime": [
        "trend_regime",
        "vol_regime",
        "vol_pct_rank_7d",
    ],
    "temporal": [
        "hour_sin",
        "hour_cos",
        "dow_sin",
        "dow_cos",
    ],
}

ALL_FEATURES: list[str] = [
    feat for cols in FEATURE_GROUPS.values() for feat in cols
]


def bars_for_hours(interval: str, hours: float) -> int:
    """Convert a duration in hours to an integer bar count (minimum 1)."""
    mins = TIMEFRAME_MINUTES[interval]
    return max(1, int(round((hours * 60.0) / mins)))


def build_features(df: pd.DataFrame, interval: str = "15m") -> pd.DataFrame:
    """Compute 30 strictly causal features across 7 categories from cleaned OHLCV."""
    eps = 1e-12
    work = df.copy()
    ts = pd.to_datetime(work["timestamp"], utc=True)

    close = work["close"].astype("float64")
    high = work["high"].astype("float64")
    low = work["low"].astype("float64")
    volume = work["volume"].astype("float64")
    quote_vol = (
        work["quote_volume"].astype("float64")
        if "quote_volume" in work.columns
        else volume * close
    )
    taker_buy = (
        work["taker_buy_base"].astype("float64")
        if "taker_buy_base" in work.columns
        else 0.5 * volume
    )
    num_trades = (
        work["num_trades"].astype("float64")
        if "num_trades" in work.columns
        else pd.Series(0.0, index=work.index)
    )

    # Bar-count horizons adapted cleanly per timeframe (no duplicate lags on 1h/4h)
    b_1h = max(2, bars_for_hours(interval, 1.0))
    b_4h = max(4, bars_for_hours(interval, 4.0))
    b_24h = max(6, bars_for_hours(interval, 24.0))
    b_24h_w = max(24, bars_for_hours(interval, 24.0))
    b_7d = max(42, bars_for_hours(interval, 24.0 * 7.0))

    feats = pd.DataFrame(index=work.index)

    # 1. Momentum (5)
    feats["ret_1bar"] = close / (close.shift(1) + eps) - 1.0
    feats["ret_1h"] = close / (close.shift(b_1h) + eps) - 1.0
    feats["ret_4h"] = close / (close.shift(b_4h) + eps) - 1.0
    feats["ret_24h"] = close / (close.shift(b_24h) + eps) - 1.0
    feats["roc_accel"] = feats["ret_1h"] - (b_1h / float(b_4h)) * feats["ret_4h"]

    # 2. Trend (5)
    ema20 = close.ewm(span=20, adjust=False, min_periods=20).mean()
    ema50 = close.ewm(span=50, adjust=False, min_periods=50).mean()
    feats["ema20_dist"] = close / (ema20 + eps) - 1.0
    feats["ema50_dist"] = close / (ema50 + eps) - 1.0
    feats["ema20_50_spread"] = ema20 / (ema50 + eps) - 1.0
    feats["ema20_slope"] = (ema20 - ema20.shift(4)) / (ema20.shift(4) + eps)
    feats["ema50_slope"] = (ema50 - ema50.shift(8)) / (ema50.shift(8) + eps)

    # 3. Volatility (5)
    prev_close = close.shift(1)
    tr = np.maximum(
        high - low,
        np.maximum((high - prev_close).abs(), (low - prev_close).abs()),
    )
    atr14 = tr.ewm(alpha=1.0 / 14.0, adjust=False, min_periods=14).mean()
    feats["atr14_pct"] = atr14 / (close + eps)

    log_ret_1 = np.log((close + eps) / (prev_close + eps))
    w_rv1h = max(4, bars_for_hours(interval, 1.0))
    w_rv4h = max(8, bars_for_hours(interval, 4.0))
    w_rv24h = max(24, bars_for_hours(interval, 24.0))
    feats["rv_1h"] = log_ret_1.rolling(w_rv1h, min_periods=4).std()
    feats["rv_4h"] = log_ret_1.rolling(w_rv4h, min_periods=6).std()
    feats["rv_24h"] = log_ret_1.rolling(w_rv24h, min_periods=12).std()
    feats["hl_range_pct"] = (high - low) / (close + eps)

    # 4. Volume (4)
    log_vol = np.log1p(np.maximum(volume, 0.0))
    feats["vol_change_1"] = log_vol - log_vol.shift(1)
    lv_mean = log_vol.rolling(b_24h_w, min_periods=12).mean()
    lv_std = log_vol.rolling(b_24h_w, min_periods=12).std()
    feats["vol_zscore_24h"] = (log_vol - lv_mean) / (lv_std + 1e-6)

    vol_ma_4h = volume.rolling(max(4, bars_for_hours(interval, 4.0)), min_periods=4).mean()
    vol_ma_24h = volume.rolling(b_24h_w, min_periods=12).mean()
    feats["vol_ratio_4h_24h"] = vol_ma_4h / (vol_ma_24h + 1e-6)

    log_qvol = np.log1p(np.maximum(quote_vol, 0.0))
    lq_mean = log_qvol.rolling(b_24h_w, min_periods=12).mean()
    lq_std = log_qvol.rolling(b_24h_w, min_periods=12).std()
    feats["quote_vol_zscore_24h"] = (log_qvol - lq_mean) / (lq_std + 1e-6)

    # 5. Market Flow (4)
    tbr = np.where(volume > 0.0, np.clip(taker_buy / (volume + eps), 0.0, 1.0), 0.5)
    tbr_s = pd.Series(tbr, index=work.index, dtype="float64")
    feats["taker_buy_ratio"] = tbr_s
    feats["taker_buy_ratio_ma4"] = tbr_s.rolling(4, min_periods=1).mean()
    feats["order_flow_imbalance"] = 2.0 * tbr_s - 1.0

    log_tr = np.log1p(np.maximum(num_trades, 0.0))
    lt_mean = log_tr.rolling(b_24h_w, min_periods=12).mean()
    lt_std = log_tr.rolling(b_24h_w, min_periods=12).std()
    feats["trade_count_zscore_24h"] = (log_tr - lt_mean) / (lt_std + 1e-6)

    # 6. Market Regime (3)
    feats["trend_regime"] = np.clip((ema20 - ema50) / (atr14 + eps), -10.0, 10.0)
    feats["vol_regime"] = np.clip(feats["rv_4h"] / (feats["rv_24h"] + 1e-6), 0.0, 10.0)
    feats["vol_pct_rank_7d"] = feats["rv_24h"].rolling(b_7d, min_periods=24).rank(pct=True)

    # 7. Temporal (4)
    hour_frac = ts.dt.hour.astype("float64") + ts.dt.minute.astype("float64") / 60.0
    dow = ts.dt.dayofweek.astype("float64")
    feats["hour_sin"] = np.sin(2.0 * np.pi * hour_frac / 24.0)
    feats["hour_cos"] = np.cos(2.0 * np.pi * hour_frac / 24.0)
    feats["dow_sin"] = np.sin(2.0 * np.pi * dow / 7.0)
    feats["dow_cos"] = np.cos(2.0 * np.pi * dow / 7.0)

    feats = feats[ALL_FEATURES].replace([np.inf, -np.inf], np.nan)
    return feats


def build_targets(
    df: pd.DataFrame,
    horizon_bars: int = 4,
    cost_threshold: float = 0.0,
) -> pd.DataFrame:
    """Build forward return regression and direction classification targets."""
    out = pd.DataFrame(index=df.index)
    future_close = df["close"].shift(-horizon_bars)
    out["target_return"] = future_close / df["close"] - 1.0
    out["target_direction"] = np.where(
        out["target_return"].notna(), (out["target_return"] > 0.0).astype("float64"), np.nan
    )
    out["target_profitable"] = np.where(
        out["target_return"].notna(),
        (out["target_return"] > cost_threshold).astype("float64"),
        np.nan,
    )
    out["label_end_timestamp"] = pd.to_datetime(
        df["timestamp"].shift(-horizon_bars), utc=True
    )
    return out


def prepare_feature_dataset(
    df: pd.DataFrame,
    interval: str = "15m",
    horizon_bars: int = 4,
    cost_threshold: float = 0.0,
    drop_imputed: bool = True,
) -> tuple[pd.DataFrame, list[str]]:
    """Combine cleaned OHLCV, causal features, and targets, dropping warmup/tail NaNs."""
    feats = build_features(df, interval=interval)
    targs = build_targets(df, horizon_bars=horizon_bars, cost_threshold=cost_threshold)

    base_cols = [
        c
        for c in [
            "timestamp",
            "open",
            "high",
            "low",
            "close",
            "volume",
            "quote_volume",
            "num_trades",
            "taker_buy_base",
            "is_imputed",
        ]
        if c in df.columns
    ]
    combined = pd.concat([df[base_cols], feats, targs], axis=1)
    req_cols = ALL_FEATURES + ["target_return", "target_direction", "label_end_timestamp"]
    valid = combined.dropna(subset=req_cols).copy()
    if drop_imputed and "is_imputed" in valid.columns:
        valid = valid[~valid["is_imputed"].astype(bool)].copy()
    valid["target_direction"] = valid["target_direction"].astype("int64")
    valid["target_profitable"] = valid["target_profitable"].astype("int64")
    return valid.reset_index(drop=True), list(ALL_FEATURES)


def verify_no_feature_leakage(
    df: pd.DataFrame,
    interval: str = "15m",
    test_idx: int | None = None,
) -> bool:
    """Verify causal invariance: mutating rows strictly after test_idx does not alter test_idx."""
    if len(df) < 100:
        raise ValueError("Need at least 100 rows to verify feature causality.")
    idx = int(len(df) // 2) if test_idx is None else int(test_idx)
    if not (0 <= idx < len(df) - 1):
        raise ValueError(f"test_idx={idx} must be within [0, {len(df) - 2}]")

    feats_orig = build_features(df, interval=interval)
    mutated = df.copy()
    for col in ["open", "high", "low", "close"]:
        if col in mutated.columns:
            mutated[col] = mutated[col].astype("float64")
            mutated.loc[idx + 1 :, col] = mutated.loc[idx + 1 :, col] * 1.73
    for col in ["volume", "quote_volume", "taker_buy_base", "taker_buy_quote", "num_trades"]:
        if col in mutated.columns:
            mutated[col] = mutated[col].astype("float64")
            mutated.loc[idx + 1 :, col] = mutated.loc[idx + 1 :, col] * 3.5

    feats_mut = build_features(mutated, interval=interval)
    row_a = feats_orig.iloc[idx].to_numpy(dtype="float64")
    row_b = feats_mut.iloc[idx].to_numpy(dtype="float64")
    return bool(np.allclose(row_a, row_b, rtol=0.0, atol=1e-12, equal_nan=True))
