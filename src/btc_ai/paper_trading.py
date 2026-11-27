"""Multi-timeframe timestamp prediction engine & live paper-trading simulator."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from .backtest import BacktestResult, run_backtest
from .config import TIMEFRAME_MINUTES
from .decision_engine import CostModel, TradingDecisionEngine
from .features import ALL_FEATURES, build_features, prepare_feature_dataset
from .models import LightGBMModel
from .risk_management import RiskManager
from .validation import chronological_dev_test_split


class MultiTimeframeForecaster:
    """Manages independent LightGBM models across 5m, 15m, 1h, and 4h timestamps."""

    def __init__(self, cfg: dict[str, Any]) -> None:
        self.cfg = cfg
        self.models: dict[str, LightGBMModel] = {}
        self.eval_results: dict[str, BacktestResult] = {}
        self.cost_model = CostModel.from_config(cfg)

    def train_and_evaluate_all(
        self,
        clean_dfs: dict[str, pd.DataFrame],
        timeframes: list[str] | None = None,
        eval_days: int = 30,
        decision_params: dict[str, float] | None = None,
    ) -> tuple[pd.DataFrame, dict[str, BacktestResult]]:
        """Train H=1 next-candle LightGBM per timeframe, evaluate OOS, then fit latest model."""
        tfs = timeframes or list(self.cfg.get("timeframes", ["5m", "15m", "1h", "4h"]))
        seed = int(self.cfg.get("random_seed", 42))
        dp = decision_params or {}

        rows: list[dict[str, Any]] = []
        for tf in tfs:
            raw_clean = clean_dfs[tf]
            feat_df, feat_cols = prepare_feature_dataset(
                raw_clean, interval=tf, horizon_bars=1, drop_imputed=True
            )
            # Chronological split using min(eval_days, 25% of span)
            span_days = (
                feat_df["timestamp"].max() - feat_df["timestamp"].min()
            ).total_seconds() / 86400.0
            test_d = int(min(eval_days, max(7, span_days * 0.25)))
            dev_df, test_df = chronological_dev_test_split(feat_df, test_days=test_d, purge_bars=1)

            eval_model = LightGBMModel(n_estimators=300, random_seed=seed)
            eval_model.fit(
                dev_df[feat_cols],
                dev_df["target_return"].to_numpy(),
                dev_df["target_direction"].to_numpy(),
                horizon_bars=1,
            )
            test_preds = eval_model.predict_bundle(test_df[feat_cols])

            de = TradingDecisionEngine(
                cost_model=self.cost_model,
                uncertainty_k=float(dp.get("uncertainty_k", self.cfg["decision"]["uncertainty_k"])),
                safety_margin_bps=float(
                    dp.get("safety_margin_bps", self.cfg["decision"]["safety_margin_bps"])
                ),
                entry_edge_bps=float(self.cfg["decision"]["entry_edge_bps"]),
                exit_return_bps=float(self.cfg["decision"]["exit_return_bps"]),
                exit_buffer_bps=float(self.cfg["decision"]["exit_buffer_bps"]),
                min_prob_long=float(dp.get("min_prob_long", self.cfg["decision"]["min_prob_long"])),
                min_hold_bars=int(self.cfg["decision"]["min_hold_bars"]),
            )
            rm = RiskManager.from_config(self.cfg)
            bt = run_backtest(
                test_df,
                test_preds,
                de,
                rm,
                self.cost_model,
                interval=tf,
                name=f"LGBM_{tf}",
            )
            self.eval_results[tf] = bt

            # Refit production model on full closed dataset for latest timestamp forecasting
            prod_model = LightGBMModel(n_estimators=300, random_seed=seed)
            prod_model.fit(
                feat_df[feat_cols],
                feat_df["target_return"].to_numpy(),
                feat_df["target_direction"].to_numpy(),
                horizon_bars=1,
            )
            self.models[tf] = prod_model

            m = bt.metrics
            rows.append(
                {
                    "timeframe": tf,
                    "dev_rows": len(dev_df),
                    "oos_rows": len(test_df),
                    "oos_days": test_d,
                    "net_return": m["net_return"],
                    "sharpe_ratio": m["sharpe_ratio"],
                    "sortino_ratio": m["sortino_ratio"],
                    "max_drawdown": m["max_drawdown"],
                    "win_rate": m["win_rate"],
                    "profit_factor": m["profit_factor"],
                    "n_trades": m["n_trades"],
                    "auc": m["auc"],
                    "ece": m["ece"],
                    "ic_spearman": m["ic_spearman"],
                }
            )

        return pd.DataFrame(rows), self.eval_results

    def predict_latest_all_timeframes(
        self,
        clean_dfs: dict[str, pd.DataFrame],
        live_spread_bps: float | None = None,
        decision_params: dict[str, float] | None = None,
    ) -> pd.DataFrame:
        """Predict next-candle timestamp returns & LONG/EXIT/WAIT decisions for every timeframe."""
        dp = decision_params or {}
        de = TradingDecisionEngine(
            cost_model=self.cost_model,
            uncertainty_k=float(dp.get("uncertainty_k", self.cfg["decision"]["uncertainty_k"])),
            safety_margin_bps=float(
                dp.get("safety_margin_bps", self.cfg["decision"]["safety_margin_bps"])
            ),
            entry_edge_bps=float(self.cfg["decision"]["entry_edge_bps"]),
            exit_return_bps=float(self.cfg["decision"]["exit_return_bps"]),
            exit_buffer_bps=float(self.cfg["decision"]["exit_buffer_bps"]),
            min_prob_long=float(dp.get("min_prob_long", self.cfg["decision"]["min_prob_long"])),
            min_hold_bars=int(self.cfg["decision"]["min_hold_bars"]),
        )
        rm = RiskManager.from_config(self.cfg)

        forecasts: list[dict[str, Any]] = []
        for tf, model in self.models.items():
            df_tf = clean_dfs[tf].sort_values("timestamp").reset_index(drop=True)
            feats = build_features(df_tf, interval=tf)
            valid_idx = feats.dropna(subset=ALL_FEATURES).index
            last_i = int(valid_idx[-1])

            X_last = feats.loc[[last_i], ALL_FEATURES]
            bundle = model.predict_bundle(X_last).iloc[0]

            sig_ts = pd.Timestamp(df_tf.loc[last_i, "timestamp"]).tz_convert("UTC")
            dt = pd.Timedelta(minutes=TIMEFRAME_MINUTES[tf])
            target_ts = sig_ts + dt
            sig_wib = sig_ts.tz_convert("Asia/Jakarta")
            target_wib = target_ts.tz_convert("Asia/Jakarta")

            cur_px = float(df_tf.loc[last_i, "close"])
            atr_pct = float(feats.loc[last_i, "atr14_pct"])
            rv_24h = float(feats.loc[last_i, "rv_24h"])

            eval_out = de.evaluate(
                predicted_return=float(bundle["predicted_return"]),
                uncertainty=float(bundle["uncertainty"]),
                prob_up=float(bundle["prob_up"]),
                atr_pct=atr_pct,
                position_open=False,
                live_spread_bps=live_spread_bps,
            )
            target_size = (
                rm.compute_position_size(
                    rv_bar=rv_24h,
                    risk_adjusted_edge=eval_out["risk_adjusted_edge"],
                    uncertainty=eval_out["uncertainty"],
                    interval=tf,
                )
                if eval_out["decision"] == "LONG"
                else 0.0
            )
            pred_price = cur_px * (1.0 + eval_out["predicted_return"])

            forecasts.append(
                {
                    "timeframe": tf,
                    "signal_time_utc": sig_ts.strftime("%Y-%m-%d %H:%M"),
                    "signal_time_wib": sig_wib.strftime("%Y-%m-%d %H:%M"),
                    "target_time_utc": target_ts.strftime("%Y-%m-%d %H:%M"),
                    "target_time_wib": target_wib.strftime("%Y-%m-%d %H:%M"),
                    "current_price": cur_px,
                    "predicted_price": pred_price,
                    "predicted_return_pct": eval_out["predicted_return"] * 100.0,
                    "uncertainty_pct": eval_out["uncertainty"] * 100.0,
                    "estimated_cost_pct": eval_out["estimated_cost"] * 100.0,
                    "expected_net_return_pct": eval_out["expected_net_return"] * 100.0,
                    "risk_adjusted_edge_pct": eval_out["risk_adjusted_edge"] * 100.0,
                    "prob_up": eval_out["prob_up"],
                    "decision": eval_out["decision"],
                    "target_size_pct": target_size * 100.0,
                    "reason": eval_out["reason"],
                }
            )

        return pd.DataFrame(forecasts)


def run_paper_trading_replay(
    clean_df: pd.DataFrame,
    cfg: dict[str, Any],
    interval: str = "15m",
    horizon_bars: int = 4,
    paper_days: int = 14,
    decision_params: dict[str, float] | None = None,
) -> tuple[BacktestResult, pd.DataFrame]:
    """Train prior to paper_days and replay paper trading chronologically on the latest window."""
    feat_df, feat_cols = prepare_feature_dataset(
        clean_df, interval=interval, horizon_bars=horizon_bars, drop_imputed=True
    )
    train_df, paper_df = chronological_dev_test_split(
        feat_df, test_days=paper_days, purge_bars=horizon_bars
    )

    seed = int(cfg.get("random_seed", 42))
    model = LightGBMModel(n_estimators=350, random_seed=seed)
    model.fit(
        train_df[feat_cols],
        train_df["target_return"].to_numpy(),
        train_df["target_direction"].to_numpy(),
        horizon_bars=horizon_bars,
    )
    paper_preds = model.predict_bundle(paper_df[feat_cols])

    cost_model = CostModel.from_config(cfg)
    dp = decision_params or {}
    de = TradingDecisionEngine(
        cost_model=cost_model,
        uncertainty_k=float(dp.get("uncertainty_k", cfg["decision"]["uncertainty_k"])),
        safety_margin_bps=float(dp.get("safety_margin_bps", cfg["decision"]["safety_margin_bps"])),
        entry_edge_bps=float(cfg["decision"]["entry_edge_bps"]),
        exit_return_bps=float(cfg["decision"]["exit_return_bps"]),
        exit_buffer_bps=float(cfg["decision"]["exit_buffer_bps"]),
        min_prob_long=float(dp.get("min_prob_long", cfg["decision"]["min_prob_long"])),
        min_hold_bars=int(cfg["decision"]["min_hold_bars"]),
    )
    rm = RiskManager.from_config(cfg)
    bt = run_backtest(
        paper_df,
        paper_preds,
        de,
        rm,
        cost_model,
        interval=interval,
        name=f"PaperTrading_{interval}_{paper_days}d",
    )
    return bt, paper_df
