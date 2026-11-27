"""Automated retraining pipeline: rolling windows, cadence comparison & shadow promotion."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from .backtest import run_backtest
from .decision_engine import CostModel, TradingDecisionEngine
from .models import LightGBMModel, save_model_bundle
from .risk_management import RiskManager


def run_rolling_retraining_experiment(
    df: pd.DataFrame,
    feature_cols: list[str],
    cfg: dict[str, Any],
    window_months: int,
    cadence: str = "weekly",
    eval_days: int = 60,
    horizon_bars: int = 4,
    interval: str = "15m",
    decision_params: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Evaluate a (rolling_window, cadence) retraining schedule over a common OOS window."""
    if cadence not in {"daily", "weekly"}:
        raise ValueError(f"Unsupported cadence: {cadence}")

    work = df.sort_values("timestamp").reset_index(drop=True)
    ts = pd.to_datetime(work["timestamp"], utc=True)
    label_end = pd.to_datetime(work["label_end_timestamp"], utc=True)

    eval_end = ts.max()
    eval_start = eval_end - pd.Timedelta(days=eval_days)
    step_delta = pd.Timedelta(days=1 if cadence == "daily" else 7)
    window_delta = pd.Timedelta(days=int(round(window_months * 30.5)))

    eval_indices: list[int] = []
    pred_chunks: list[pd.DataFrame] = []

    t_cursor = eval_start
    n_retrains = 0
    t0 = time.perf_counter()
    seed = int(cfg.get("random_seed", 42))

    while t_cursor < eval_end:
        t_next = min(t_cursor + step_delta, eval_end + pd.Timedelta(seconds=1))
        train_start = t_cursor - window_delta

        # Strictly purged training slice: label_end < t_cursor
        train_mask = (ts >= train_start) & (label_end < t_cursor)
        eval_mask = (ts >= t_cursor) & (ts < t_next)

        if train_mask.sum() >= 300 and eval_mask.sum() > 0:
            train_slice = work.loc[train_mask]
            eval_slice = work.loc[eval_mask]

            model = LightGBMModel(
                n_estimators=250,
                learning_rate=0.03,
                num_leaves=15,
                max_depth=4,
                min_child_samples=80,
                random_seed=seed,
            )
            model.fit(
                train_slice[feature_cols],
                train_slice["target_return"].to_numpy(),
                train_slice["target_direction"].to_numpy(),
                horizon_bars=horizon_bars,
            )
            preds = model.predict_bundle(eval_slice[feature_cols])
            eval_indices.extend(eval_slice.index.tolist())
            pred_chunks.append(preds)
            n_retrains += 1

        t_cursor = t_next

    elapsed_sec = time.perf_counter() - t0
    if not pred_chunks:
        raise ValueError("No evaluation predictions generated in retraining experiment.")

    oos_df = work.loc[eval_indices].reset_index(drop=True)
    oos_preds = pd.concat(pred_chunks, ignore_index=True)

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
        oos_df,
        oos_preds,
        de,
        rm,
        cost_model,
        interval=interval,
        name=f"Roll_{window_months}m_{cadence}",
    )

    return {
        "window_months": int(window_months),
        "cadence": cadence,
        "n_retrains": n_retrains,
        "train_time_sec": float(elapsed_sec),
        "oos_rows": len(oos_df),
        "backtest": bt,
        "metrics": bt.metrics,
    }


def run_shadow_promotion_simulation(
    df: pd.DataFrame,
    feature_cols: list[str],
    cfg: dict[str, Any],
    window_months: int = 12,
    cadence: str = "weekly",
    eval_days: int = 84,
    shadow_days: int = 7,
    horizon_bars: int = 4,
    interval: str = "15m",
    registry_dir: str | Path = "models/registry",
    decision_params: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Simulate automated Champion vs Challenger retraining, shadow evaluation & promotion."""
    work = df.sort_values("timestamp").reset_index(drop=True)
    ts = pd.to_datetime(work["timestamp"], utc=True)
    label_end = pd.to_datetime(work["label_end_timestamp"], utc=True)
    seed = int(cfg.get("random_seed", 42))

    eval_end = ts.max()
    eval_start = eval_end - pd.Timedelta(days=eval_days)
    window_delta = pd.Timedelta(days=int(round(window_months * 30.5)))
    step_delta = pd.Timedelta(days=1 if cadence == "daily" else 7)
    shadow_delta = pd.Timedelta(days=shadow_days)

    reg_path = Path(registry_dir)
    reg_path.mkdir(parents=True, exist_ok=True)

    # Train initial Champion before eval_start
    init_mask = (ts >= eval_start - window_delta) & (label_end < eval_start)
    champion = LightGBMModel(n_estimators=250, random_seed=seed)
    champion.fit(
        work.loc[init_mask, feature_cols],
        work.loc[init_mask, "target_return"].to_numpy(),
        work.loc[init_mask, "target_direction"].to_numpy(),
        horizon_bars=horizon_bars,
    )
    champ_version = 1
    save_model_bundle(
        champion,
        reg_path / f"champion_v{champ_version}.joblib",
        metadata={"version": champ_version, "created_at": str(eval_start), "role": "initial_champion"},
    )

    cost_model = CostModel.from_config(cfg)
    dp = decision_params or {}
    min_sharpe_imp = float(cfg["retraining"].get("min_sharpe_improvement", 0.05))

    def _make_de() -> TradingDecisionEngine:
        return TradingDecisionEngine(
            cost_model=cost_model,
            uncertainty_k=float(dp.get("uncertainty_k", cfg["decision"]["uncertainty_k"])),
            safety_margin_bps=float(dp.get("safety_margin_bps", cfg["decision"]["safety_margin_bps"])),
            entry_edge_bps=float(cfg["decision"]["entry_edge_bps"]),
            exit_return_bps=float(cfg["decision"]["exit_return_bps"]),
            exit_buffer_bps=float(cfg["decision"]["exit_buffer_bps"]),
            min_prob_long=float(dp.get("min_prob_long", cfg["decision"]["min_prob_long"])),
            min_hold_bars=int(cfg["decision"]["min_hold_bars"]),
        )

    audit_log: list[dict[str, Any]] = []
    t_cursor = eval_start
    round_id = 0

    while t_cursor + shadow_delta <= eval_end:
        round_id += 1
        train_mask = (ts >= t_cursor - window_delta) & (label_end < t_cursor)
        shadow_end = min(t_cursor + shadow_delta, eval_end + pd.Timedelta(seconds=1))
        shadow_mask = (ts >= t_cursor) & (ts < shadow_end)

        if train_mask.sum() < 300 or shadow_mask.sum() < 20:
            break

        challenger = LightGBMModel(n_estimators=250, random_seed=seed + round_id)
        challenger.fit(
            work.loc[train_mask, feature_cols],
            work.loc[train_mask, "target_return"].to_numpy(),
            work.loc[train_mask, "target_direction"].to_numpy(),
            horizon_bars=horizon_bars,
        )

        shadow_df = work.loc[shadow_mask].reset_index(drop=True)
        champ_preds = champion.predict_bundle(shadow_df[feature_cols])
        chal_preds = challenger.predict_bundle(shadow_df[feature_cols])

        bt_champ = run_backtest(
            shadow_df, champ_preds, _make_de(), RiskManager.from_config(cfg), cost_model, interval=interval
        )
        bt_chal = run_backtest(
            shadow_df, chal_preds, _make_de(), RiskManager.from_config(cfg), cost_model, interval=interval
        )

        mc = bt_champ.metrics
        ml = bt_chal.metrics
        sharpe_diff = ml["sharpe_ratio"] - mc["sharpe_ratio"]
        ret_diff = ml["net_return"] - mc["net_return"]
        auc_ok = np.isfinite(ml["auc"]) and ml["auc"] >= 0.50
        dd_ok = abs(ml["max_drawdown"]) <= float(cfg["risk"]["hard_drawdown_pct"])

        promote = bool(
            auc_ok
            and dd_ok
            and (
                (sharpe_diff >= min_sharpe_imp and ret_diff >= -0.002)
                or (mc["sharpe_ratio"] <= 0.0 and ml["sharpe_ratio"] > mc["sharpe_ratio"] + 0.01)
            )
        )

        if promote:
            champion = challenger
            champ_version += 1
            save_model_bundle(
                champion,
                reg_path / f"champion_v{champ_version}.joblib",
                metadata={
                    "version": champ_version,
                    "promoted_at": str(shadow_end),
                    "shadow_sharpe": ml["sharpe_ratio"],
                    "shadow_net_return": ml["net_return"],
                    "shadow_auc": ml["auc"],
                },
            )
            status = f"PROMOTED -> v{champ_version}"
        else:
            status = f"REJECTED (keep v{champ_version})"

        audit_log.append(
            {
                "round": round_id,
                "retrain_time": str(t_cursor),
                "shadow_end": str(shadow_end),
                "champion_version": champ_version,
                "champ_sharpe": mc["sharpe_ratio"],
                "chal_sharpe": ml["sharpe_ratio"],
                "champ_net_ret": mc["net_return"],
                "chal_net_ret": ml["net_return"],
                "champ_auc": mc["auc"],
                "chal_auc": ml["auc"],
                "chal_ece": ml["ece"],
                "promoted": promote,
                "status": status,
            }
        )
        t_cursor = t_cursor + step_delta

    registry_file = reg_path / "registry.json"
    with open(registry_file, "w", encoding="utf-8") as f:
        json.dump(
            {
                "active_champion_version": champ_version,
                "window_months": window_months,
                "cadence": cadence,
                "shadow_days": shadow_days,
                "audit_log": audit_log,
            },
            f,
            indent=2,
        )

    return {
        "active_champion_version": champ_version,
        "audit_df": pd.DataFrame(audit_log),
        "registry_file": str(registry_file),
    }
