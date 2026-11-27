"""Leak-free cost-aware backtester, mandatory baselines, and OOS threshold tuning."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from .decision_engine import CostModel, TradingDecisionEngine
from .metrics import compute_all_metrics
from .risk_management import RiskManager


@dataclass
class BacktestResult:
    name: str
    equity_df: pd.DataFrame
    trades_df: pd.DataFrame
    metrics: dict[str, float]
    decisions_summary: dict[str, int]


def run_backtest(
    df: pd.DataFrame,
    predictions_df: pd.DataFrame,
    decision_engine: TradingDecisionEngine,
    risk_manager: RiskManager,
    cost_model: CostModel,
    interval: str = "15m",
    name: str = "AI_Strategy",
) -> BacktestResult:
    """Run strictly causal bar-by-bar backtest with execution latency and transaction costs."""
    if len(df) != len(predictions_df):
        raise ValueError(f"df ({len(df)}) and predictions_df ({len(predictions_df)}) length mismatch")

    work = df.reset_index(drop=True)
    preds = predictions_df.reset_index(drop=True)
    n = len(work)
    latency = max(1, int(cost_model.latency_bars))

    risk_manager.reset()
    cash = float(risk_manager.initial_capital)
    btc_qty = 0.0
    position_open = False
    bars_held = 0
    entry_price = 0.0
    entry_time: pd.Timestamp | None = None
    entry_cost = 0.0
    entry_trade_value = 0.0
    entry_equity = cash
    entry_size_pct = 0.0

    # Pending order queued at bar t -> filled at bar t + latency open
    pending_order: dict[str, Any] | None = None

    timestamps = pd.to_datetime(work["timestamp"], utc=True).to_numpy()
    opens = work["open"].to_numpy(dtype="float64")
    closes = work["close"].to_numpy(dtype="float64")
    atr_arr = (
        work["atr14_pct"].to_numpy(dtype="float64")
        if "atr14_pct" in work.columns
        else np.full(n, 0.004, dtype="float64")
    )
    rv_arr = (
        work["rv_24h"].to_numpy(dtype="float64")
        if "rv_24h" in work.columns
        else atr_arr
    )

    pred_ret_arr = preds["predicted_return"].to_numpy(dtype="float64")
    unc_arr = preds["uncertainty"].to_numpy(dtype="float64")
    prob_arr = preds["prob_up"].to_numpy(dtype="float64")

    equity_records: list[dict[str, Any]] = []
    trades_records: list[dict[str, Any]] = []
    decision_counts = {"LONG": 0, "EXIT": 0, "WAIT": 0}
    prev_equity = cash
    prev_pos_frac = 0.0

    for t in range(n):
        ts_t = pd.Timestamp(timestamps[t])
        exec_px = float(opens[t])
        close_px = float(closes[t])
        turnover_t = 0.0

        # 1. Execute any pending order scheduled for bar t open
        if pending_order is not None and pending_order["exec_bar"] == t:
            action = pending_order["action"]
            sig_atr = float(pending_order["signal_atr"])
            c_rate = cost_model.estimate_one_way_cost(atr_pct=sig_atr)

            if action == "LONG" and not position_open:
                w = float(pending_order["target_size"])
                alloc = cash * w
                if alloc > 1.0:
                    trade_value = alloc / (1.0 + c_rate)
                    cost_paid = alloc - trade_value
                    btc_qty = trade_value / exec_px
                    cash -= alloc

                    position_open = True
                    bars_held = 0
                    entry_price = exec_px
                    entry_time = ts_t
                    entry_cost = cost_paid
                    entry_trade_value = trade_value
                    entry_equity = cash + alloc
                    entry_size_pct = w
                    turnover_t += w
                    risk_manager.on_entry()
            elif action == "EXIT" and position_open and btc_qty > 0.0:
                gross_proceeds = btc_qty * exec_px
                exit_cost = gross_proceeds * c_rate
                net_proceeds = gross_proceeds - exit_cost
                cash += net_proceeds

                total_cost = entry_cost + exit_cost
                net_pnl = net_proceeds - (entry_trade_value + entry_cost)
                net_ret = net_pnl / max(entry_trade_value + entry_cost, 1e-9)
                gross_ret = exec_px / entry_price - 1.0

                trades_records.append(
                    {
                        "entry_time": entry_time,
                        "exit_time": ts_t,
                        "entry_price": entry_price,
                        "exit_price": exec_px,
                        "size_pct": entry_size_pct,
                        "gross_ret": gross_ret,
                        "cost_paid": total_cost,
                        "net_pnl": net_pnl,
                        "net_ret": net_ret,
                        "holding_bars": bars_held,
                        "exit_reason": pending_order["reason"],
                    }
                )
                turnover_t += prev_pos_frac
                btc_qty = 0.0
                position_open = False
                bars_held = 0
                risk_manager.on_exit()

            pending_order = None

        if position_open:
            bars_held += 1

        # 2. Mark-to-market at bar t close
        equity_t = cash + btc_qty * close_px
        dd_t = risk_manager.update_bar(equity_t, ts_t)
        bar_ret = (equity_t / prev_equity - 1.0) if prev_equity > 0 else 0.0
        pos_frac = (btc_qty * close_px / equity_t) if equity_t > 0 else 0.0

        # 3. Evaluate trading decision at bar t close (causal: only info <= t)
        decision = "WAIT"
        if t + latency < n and np.isfinite(pred_ret_arr[t]) and np.isfinite(prob_arr[t]):
            atr_t = float(atr_arr[t]) if np.isfinite(atr_arr[t]) else 0.004
            rv_t = float(rv_arr[t]) if np.isfinite(rv_arr[t]) else atr_t

            risk_exit, risk_exit_reason = (
                risk_manager.check_exit_triggers(entry_price, close_px)
                if position_open
                else (False, "")
            )
            entry_ok, entry_block_reason = risk_manager.check_entry_constraints()

            eval_out = decision_engine.evaluate(
                predicted_return=float(pred_ret_arr[t]),
                uncertainty=float(unc_arr[t]) if np.isfinite(unc_arr[t]) else 0.005,
                prob_up=float(prob_arr[t]),
                atr_pct=atr_t,
                position_open=position_open,
                bars_held=bars_held,
                risk_exit_triggered=risk_exit,
                risk_exit_reason=risk_exit_reason,
                entry_allowed=entry_ok,
                entry_block_reason=entry_block_reason,
            )
            decision = eval_out["decision"]

            if decision == "LONG" and not position_open and pending_order is None:
                size_frac = risk_manager.compute_position_size(
                    rv_bar=rv_t,
                    risk_adjusted_edge=eval_out["risk_adjusted_edge"],
                    uncertainty=eval_out["uncertainty"],
                    interval=interval,
                )
                if size_frac > 0.05:
                    pending_order = {
                        "action": "LONG",
                        "exec_bar": t + latency,
                        "target_size": size_frac,
                        "signal_atr": atr_t,
                        "reason": eval_out["reason"],
                    }
                else:
                    decision = "WAIT"
            elif decision == "EXIT" and position_open and pending_order is None:
                pending_order = {
                    "action": "EXIT",
                    "exec_bar": t + latency,
                    "signal_atr": atr_t,
                    "reason": eval_out["reason"],
                }

        decision_counts[decision] += 1
        equity_records.append(
            {
                "timestamp": ts_t,
                "close": close_px,
                "equity": equity_t,
                "bar_return": bar_ret,
                "drawdown": -dd_t,
                "position": pos_frac,
                "decision": decision,
                "turnover": turnover_t,
            }
        )
        prev_equity = equity_t
        prev_pos_frac = pos_frac

    # Record open MTM position at end of sample for clean trade-metric accounting
    if position_open and btc_qty > 0.0:
        last_close = float(closes[-1])
        c_rate = cost_model.estimate_one_way_cost(
            atr_pct=float(atr_arr[-1]) if np.isfinite(atr_arr[-1]) else 0.004
        )
        gross_proceeds = btc_qty * last_close
        est_exit_cost = gross_proceeds * c_rate
        net_proceeds = gross_proceeds - est_exit_cost
        net_pnl = net_proceeds - (entry_trade_value + entry_cost)
        net_ret = net_pnl / max(entry_trade_value + entry_cost, 1e-9)
        trades_records.append(
            {
                "entry_time": entry_time,
                "exit_time": pd.Timestamp(timestamps[-1]),
                "entry_price": entry_price,
                "exit_price": last_close,
                "size_pct": entry_size_pct,
                "gross_ret": last_close / entry_price - 1.0,
                "cost_paid": entry_cost + est_exit_cost,
                "net_pnl": net_pnl,
                "net_ret": net_ret,
                "holding_bars": bars_held,
                "exit_reason": "END_OF_SAMPLE_MTM",
            }
        )

    equity_df = pd.DataFrame(equity_records)
    trades_df = pd.DataFrame(trades_records)

    y_true_dir = (
        work["target_direction"].to_numpy() if "target_direction" in work.columns else None
    )
    y_true_ret = (
        work["target_return"].to_numpy() if "target_return" in work.columns else None
    )
    metrics = compute_all_metrics(
        equity_df=equity_df,
        trades_df=trades_df,
        interval=interval,
        y_true_dir=y_true_dir,
        y_prob=prob_arr,
        y_true_ret=y_true_ret,
        y_pred_ret=pred_ret_arr,
    )

    return BacktestResult(
        name=name,
        equity_df=equity_df,
        trades_df=trades_df,
        metrics=metrics,
        decisions_summary=decision_counts,
    )


def run_cash_baseline(
    df: pd.DataFrame,
    interval: str = "15m",
    initial_capital: float = 10000.0,
) -> BacktestResult:
    """Cash / No-Trade baseline (0% return, 0% drawdown, 0 trades)."""
    ts = pd.to_datetime(df["timestamp"], utc=True)
    n = len(df)
    equity_df = pd.DataFrame(
        {
            "timestamp": ts,
            "close": df["close"].to_numpy(dtype="float64"),
            "equity": np.full(n, float(initial_capital), dtype="float64"),
            "bar_return": np.zeros(n, dtype="float64"),
            "drawdown": np.zeros(n, dtype="float64"),
            "position": np.zeros(n, dtype="float64"),
            "decision": ["WAIT"] * n,
            "turnover": np.zeros(n, dtype="float64"),
        }
    )
    trades_df = pd.DataFrame()
    metrics = compute_all_metrics(equity_df, trades_df, interval=interval)
    return BacktestResult(
        name="Cash / No-Trade",
        equity_df=equity_df,
        trades_df=trades_df,
        metrics=metrics,
        decisions_summary={"LONG": 0, "EXIT": 0, "WAIT": n},
    )


def run_buy_and_hold_baseline(
    df: pd.DataFrame,
    cost_model: CostModel,
    interval: str = "15m",
    initial_capital: float = 10000.0,
) -> BacktestResult:
    """Buy-and-Hold baseline entering at bar 1 open with exact spot transaction cost."""
    work = df.reset_index(drop=True)
    n = len(work)
    # Trigger deterministic LONG on bar 0 only, then hold forever
    preds = pd.DataFrame(
        {
            "predicted_return": np.concatenate([[0.10], np.zeros(n - 1)]),
            "uncertainty": np.full(n, 0.0001),
            "prob_up": np.concatenate([[0.99], np.full(n - 1, 0.60)]),
        }
    )
    de = TradingDecisionEngine(
        cost_model=cost_model,
        uncertainty_k=0.0,
        safety_margin_bps=0.0,
        entry_edge_bps=0.0,
        exit_return_bps=-10000.0,
        exit_buffer_bps=10000.0,
        min_prob_long=0.50,
        min_hold_bars=n + 10,
    )
    rm = RiskManager(
        initial_capital=initial_capital,
        max_position_pct=1.0,
        target_annual_vol=10.0,  # disable vol scaling -> 100% invested
        soft_drawdown_pct=1.0,
        hard_drawdown_pct=1.0,
        stop_loss_pct=1.0,
        take_profit_pct=100.0,
    )
    res = run_backtest(work, preds, de, rm, cost_model, interval=interval, name="Buy & Hold")
    return res


def run_ema_crossover_baseline(
    df: pd.DataFrame,
    cost_model: CostModel,
    interval: str = "15m",
    fast: int = 20,
    slow: int = 50,
    initial_capital: float = 10000.0,
) -> BacktestResult:
    """EMA 20/50 crossover baseline evaluated on the exact same latency & cost simulator."""
    work = df.reset_index(drop=True)
    close = work["close"].astype("float64")
    ema_fast = close.ewm(span=fast, adjust=False, min_periods=fast).mean()
    ema_slow = close.ewm(span=slow, adjust=False, min_periods=slow).mean()
    bullish = (ema_fast > ema_slow).to_numpy()
    n = len(work)

    preds = pd.DataFrame(
        {
            "predicted_return": np.where(bullish, 0.05, -0.05),
            "uncertainty": np.full(n, 0.0001),
            "prob_up": np.where(bullish, 0.70, 0.30),
        }
    )
    de = TradingDecisionEngine(
        cost_model=cost_model,
        uncertainty_k=0.0,
        safety_margin_bps=0.0,
        entry_edge_bps=0.0,
        exit_return_bps=0.0,
        exit_buffer_bps=0.0,
        min_prob_long=0.55,
        min_hold_bars=1,
    )
    rm = RiskManager(
        initial_capital=initial_capital,
        max_position_pct=1.0,
        target_annual_vol=10.0,
        soft_drawdown_pct=1.0,
        hard_drawdown_pct=1.0,
        cooldown_bars_after_exit=0,
        max_daily_trades=1000,
        stop_loss_pct=1.0,
        take_profit_pct=100.0,
    )
    return run_backtest(
        work, preds, de, rm, cost_model, interval=interval, name=f"EMA {fast}/{slow}"
    )


def tune_decision_thresholds_on_oof(
    oof_df: pd.DataFrame,
    oof_preds: pd.DataFrame,
    cfg: dict[str, Any],
    interval: str = "15m",
) -> tuple[dict[str, float], pd.DataFrame]:
    """Tune uncertainty_k, safety_margin_bps, and min_prob_long strictly on Walk-Forward OOS."""
    cost_model = CostModel.from_config(cfg)
    records: list[dict[str, Any]] = []

    best_score = -1e9
    best_params = {
        "uncertainty_k": float(cfg["decision"]["uncertainty_k"]),
        "safety_margin_bps": float(cfg["decision"]["safety_margin_bps"]),
        "min_prob_long": float(cfg["decision"]["min_prob_long"]),
    }

    for k in (0.0, 0.25, 0.5, 0.75):
        for margin_bps in (0.0, 2.0, 5.0):
            for p_min in (0.50, 0.52, 0.55):
                de = TradingDecisionEngine(
                    cost_model=cost_model,
                    uncertainty_k=k,
                    safety_margin_bps=margin_bps,
                    entry_edge_bps=float(cfg["decision"]["entry_edge_bps"]),
                    exit_return_bps=float(cfg["decision"]["exit_return_bps"]),
                    exit_buffer_bps=float(cfg["decision"]["exit_buffer_bps"]),
                    min_prob_long=p_min,
                    min_hold_bars=int(cfg["decision"]["min_hold_bars"]),
                )
                rm = RiskManager.from_config(cfg)
                res = run_backtest(
                    oof_df, oof_preds, de, rm, cost_model, interval=interval, name="tune"
                )
                m = res.metrics
                # Prefer meaningful trade sample (>= 10 trades) and positive risk-adjusted return
                score = (
                    m["sharpe_ratio"] + 0.5 * m["net_return"]
                    if m["n_trades"] >= 10
                    else -100.0 + m["sharpe_ratio"]
                )
                records.append(
                    {
                        "uncertainty_k": k,
                        "safety_margin_bps": margin_bps,
                        "min_prob_long": p_min,
                        "n_trades": m["n_trades"],
                        "net_return": m["net_return"],
                        "sharpe_ratio": m["sharpe_ratio"],
                        "max_drawdown": m["max_drawdown"],
                        "win_rate": m["win_rate"],
                        "score": score,
                    }
                )
                if score > best_score:
                    best_score = score
                    best_params = {
                        "uncertainty_k": k,
                        "safety_margin_bps": margin_bps,
                        "min_prob_long": p_min,
                    }

    grid_df = pd.DataFrame(records).sort_values("score", ascending=False).reset_index(drop=True)
    return best_params, grid_df
