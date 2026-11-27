"""Unit and invariant tests for the BTC/USDT AI prediction and trading pipeline."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ROOT / "src"))

from btc_ai.backtest import run_backtest, run_cash_baseline
from btc_ai.data_collector import normalize_binance_timestamp_ms
from btc_ai.data_engineering import clean_and_validate_ohlcv
from btc_ai.decision_engine import CostModel, TradingDecisionEngine
from btc_ai.features import ALL_FEATURES, FEATURE_GROUPS, build_features, verify_no_feature_leakage
from btc_ai.metrics import compute_all_metrics, evaluate_deployment_gate
from btc_ai.risk_management import RiskManager
from btc_ai.validation import PurgedWalkForwardSplit, assert_no_overlap, chronological_dev_test_split


def _make_synthetic_ohlcv(n: int = 400, interval_min: int = 15, trend: float = 0.0002) -> pd.DataFrame:
    rng = np.random.default_rng(42)
    start_ms = 1_730_419_200_000  # 2024-11-01 00:00 UTC
    step_ms = interval_min * 60 * 1000
    open_times = np.arange(n, dtype="int64") * step_ms + start_ms
    close_times = open_times + step_ms - 1

    log_rets = trend + rng.normal(0.0, 0.003, size=n)
    close = 70000.0 * np.exp(np.cumsum(log_rets))
    open_px = np.concatenate([[70000.0], close[:-1]])
    spread = np.abs(rng.normal(0.001, 0.0005, size=n)) * close
    high = np.maximum(open_px, close) + spread
    low = np.minimum(open_px, close) - spread
    volume = rng.uniform(50.0, 300.0, size=n)
    taker_buy = volume * rng.uniform(0.35, 0.65, size=n)

    return pd.DataFrame(
        {
            "open_time": open_times,
            "open": open_px,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
            "close_time": close_times,
            "quote_volume": volume * close,
            "num_trades": rng.integers(1000, 10000, size=n),
            "taker_buy_base": taker_buy,
            "taker_buy_quote": taker_buy * close,
        }
    )


def test_timestamp_ms_us_normalization() -> None:
    mixed = pd.Series(
        [
            1_730_419_200_000,       # 13-digit ms (2024-11-01)
            1_790_812_800_000_000,   # 16-digit us (2026-10-01)
        ]
    )
    norm = normalize_binance_timestamp_ms(mixed)
    assert int(norm.iloc[0]) == 1_730_419_200_000
    assert int(norm.iloc[1]) == 1_790_812_800_000
    dt0 = pd.to_datetime(norm.iloc[0], unit="ms", utc=True)
    dt1 = pd.to_datetime(norm.iloc[1], unit="ms", utc=True)
    assert dt0.year == 2024 and dt1.year == 2026
    assert dt1 > dt0


def test_data_cleaning_and_invariants() -> None:
    raw = _make_synthetic_ohlcv(120)
    # Inject a duplicate, a 3-bar gap, and a corrupt negative-price row
    dup = raw.iloc[[10]].copy()
    corrupt = raw.iloc[[20]].copy()
    corrupt.loc[:, "close"] = -100.0
    gapped = pd.concat([raw.drop(index=[30, 31]), dup, corrupt], ignore_index=True)

    clean, report = clean_and_validate_ohlcv(gapped, interval="15m", fill_gaps=True)
    assert report["duplicates_removed"] >= 1
    assert report["invalid_rows_removed"] >= 1
    assert report["gap_count"] >= 1
    assert report["imputed_bars"] == 2
    assert clean["timestamp"].is_monotonic_increasing
    assert clean["timestamp"].is_unique
    assert (clean["high"] >= np.maximum(clean["open"], clean["close"])).all()
    assert (clean["low"] <= np.minimum(clean["open"], clean["close"])).all()


def test_feature_count_and_zero_leakage() -> None:
    assert 20 <= len(ALL_FEATURES) <= 35
    assert len(FEATURE_GROUPS) == 7
    raw = _make_synthetic_ohlcv(300)
    clean, _ = clean_and_validate_ohlcv(raw, interval="15m")
    feats = build_features(clean, interval="15m")
    assert list(feats.columns) == ALL_FEATURES
    assert verify_no_feature_leakage(clean, interval="15m", test_idx=220)


def test_purged_walk_forward_no_overlap() -> None:
    raw = _make_synthetic_ohlcv(1000)
    clean, _ = clean_and_validate_ohlcv(raw, interval="15m")
    horizon = 4
    clean["label_end_timestamp"] = clean["timestamp"].shift(-horizon)
    clean = clean.dropna(subset=["label_end_timestamp"]).reset_index(drop=True)

    dev_df, test_df = chronological_dev_test_split(clean, test_days=2, purge_bars=horizon)
    assert dev_df["label_end_timestamp"].max() < test_df["timestamp"].min()

    splitter = PurgedWalkForwardSplit(
        n_splits=5, horizon_bars=horizon, embargo_bars=4, mode="expanding", min_train_frac=0.40
    )
    folds = list(splitter.split(dev_df))
    assert len(folds) == 5
    for fold in folds:
        assert_no_overlap(fold.train_idx, fold.val_idx, horizon_bars=horizon)
        assert fold.n_purged >= horizon


def test_backtest_no_lookahead_and_cost_deduction() -> None:
    # Flat price = 100.0 so any return comes purely from transaction cost deduction
    n = 15
    raw = _make_synthetic_ohlcv(n)
    raw["open"] = 100.0
    raw["high"] = 100.5
    raw["low"] = 99.5
    raw["close"] = 100.0
    clean, _ = clean_and_validate_ohlcv(raw, interval="15m")
    clean["atr14_pct"] = 0.0
    clean["rv_24h"] = 0.001

    preds = pd.DataFrame(
        {
            "predicted_return": [0.05, 0.05, 0.05, -0.05] + [0.0] * (n - 4),
            "uncertainty": [0.001] * n,
            "prob_up": [0.80, 0.80, 0.80, 0.20] + [0.50] * (n - 4),
        }
    )
    cm = CostModel(
        fee_bps_per_side=10.0,
        spread_bps_per_side=0.0,
        base_slippage_bps_per_side=0.0,
        vol_slippage_multiplier=0.0,
        latency_bars=1,
        latency_bps=0.0,
    )
    de = TradingDecisionEngine(
        cost_model=cm,
        uncertainty_k=0.0,
        safety_margin_bps=0.0,
        min_prob_long=0.55,
        min_hold_bars=1,
    )
    rm = RiskManager(
        initial_capital=10000.0,
        max_position_pct=1.0,
        target_annual_vol=10.0,
        soft_drawdown_pct=0.5,
        hard_drawdown_pct=0.9,
        cooldown_bars_after_exit=0,
    )
    res = run_backtest(clean, preds, de, rm, cm, interval="15m")

    # Signal at bar 0 -> executed at bar 1 open (not bar 0!)
    assert res.equity_df["position"].iloc[0] == 0.0
    assert res.equity_df["position"].iloc[1] > 0.0
    # Flat prices minus round-trip 20 bps fee -> final equity ~ 10000 * (1 - 0.002)
    assert len(res.trades_df) == 1
    assert np.isclose(res.metrics["net_return"], -0.001998, atol=1e-4)


def test_risk_drawdown_circuit_breaker() -> None:
    n = 30
    raw = _make_synthetic_ohlcv(n)
    # Price crashes 35% starting at bar 4
    prices = [100.0] * 4 + [65.0] * (n - 4)
    raw["open"] = prices
    raw["high"] = prices
    raw["low"] = prices
    raw["close"] = prices
    clean, _ = clean_and_validate_ohlcv(raw, interval="15m")
    clean["atr14_pct"] = 0.002
    clean["rv_24h"] = 0.002

    # Model keeps screaming LONG even during crash
    preds = pd.DataFrame(
        {
            "predicted_return": [0.05] * n,
            "uncertainty": [0.001] * n,
            "prob_up": [0.85] * n,
        }
    )
    cm = CostModel(fee_bps_per_side=10.0, spread_bps_per_side=0.0, base_slippage_bps_per_side=0.0, vol_slippage_multiplier=0.0, latency_bars=1, latency_bps=0.0)
    de = TradingDecisionEngine(cost_model=cm, uncertainty_k=0.0, safety_margin_bps=0.0, min_prob_long=0.55)
    rm = RiskManager(
        initial_capital=10000.0,
        target_annual_vol=10.0,
        soft_drawdown_pct=0.10,
        hard_drawdown_pct=0.20,
        stop_loss_pct=0.05,
    )
    res = run_backtest(clean, preds, de, rm, cm, interval="15m")
    # After exit triggered by stop-loss & hard drawdown breach (>20%), position stays flat
    assert res.equity_df["position"].iloc[-1] == 0.0
    assert len(res.trades_df) == 1


def test_all_10_metrics_and_deployment_gate() -> None:
    raw = _make_synthetic_ohlcv(80)
    clean, _ = clean_and_validate_ohlcv(raw, interval="15m")
    cash = run_cash_baseline(clean, interval="15m")
    for key in [
        "net_return",
        "cagr",
        "sharpe_ratio",
        "sortino_ratio",
        "max_drawdown",
        "win_rate",
        "profit_factor",
        "turnover",
        "auc",
        "brier_score",
        "ece",
    ]:
        assert key in cash.metrics
    assert cash.metrics["sharpe_ratio"] == 0.0
    assert cash.metrics["max_drawdown"] == 0.0

    bad_ai = {
        "net_return": -0.05,
        "sharpe_ratio": -0.4,
        "max_drawdown": -0.12,
        "auc": 0.49,
    }
    baselines = {
        "cash": {"net_return": 0.0, "sharpe_ratio": 0.0, "max_drawdown": 0.0},
        "ema_crossover": {"net_return": 0.02, "sharpe_ratio": 0.5, "max_drawdown": -0.08},
        "buy_and_hold": {"net_return": 0.10, "sharpe_ratio": 0.8, "max_drawdown": -0.15},
    }
    gate = evaluate_deployment_gate(bad_ai, baselines)
    assert gate["approved"] is False
    assert gate["status"] == "REJECT_USE_BASELINE"
