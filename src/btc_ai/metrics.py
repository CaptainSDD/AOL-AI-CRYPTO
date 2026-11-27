"""Mandatory financial, trading, classification, and calibration evaluation metrics."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.metrics import brier_score_loss, mean_absolute_error, root_mean_squared_error, roc_auc_score

from .config import BARS_PER_YEAR


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    """Compute Expected Calibration Error (ECE) over uniform probability bins."""
    yt = np.asarray(y_true, dtype="float64")
    yp = np.clip(np.asarray(y_prob, dtype="float64"), 1e-7, 1.0 - 1e-7)
    mask = np.isfinite(yt) & np.isfinite(yp)
    yt, yp = yt[mask], yp[mask]
    if len(yt) == 0:
        return float("nan")

    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(yt)
    for lo, hi in zip(bins[:-1], bins[1:]):
        in_bin = (yp >= lo) & (yp <= hi if hi == 1.0 else yp < hi)
        cnt = int(in_bin.sum())
        if cnt > 0:
            ece += (cnt / n) * abs(float(yt[in_bin].mean()) - float(yp[in_bin].mean()))
    return float(ece)


def compute_all_metrics(
    equity_df: pd.DataFrame,
    trades_df: pd.DataFrame,
    interval: str = "15m",
    y_true_dir: np.ndarray | None = None,
    y_prob: np.ndarray | None = None,
    y_true_ret: np.ndarray | None = None,
    y_pred_ret: np.ndarray | None = None,
) -> dict[str, float]:
    """Compute all 10 mandatory metrics from context.txt plus regression diagnostics."""
    bars_yr = BARS_PER_YEAR[interval]
    eq = equity_df["equity"].to_numpy(dtype="float64")
    bar_rets = equity_df["bar_return"].to_numpy(dtype="float64")

    net_return = float(eq[-1] / eq[0] - 1.0) if len(eq) >= 2 and eq[0] > 0 else 0.0

    # Time span in years for CAGR
    ts = pd.to_datetime(equity_df["timestamp"], utc=True)
    years = max((ts.iloc[-1] - ts.iloc[0]).total_seconds() / (365.25 * 86400.0), 1.0 / bars_yr)
    cagr = float((max(eq[-1] / eq[0], 1e-9)) ** (1.0 / years) - 1.0) if eq[0] > 0 else 0.0

    mean_r = float(np.mean(bar_rets)) if len(bar_rets) > 0 else 0.0
    std_r = float(np.std(bar_rets, ddof=1)) if len(bar_rets) > 1 else 0.0
    sharpe = float((mean_r / std_r) * np.sqrt(bars_yr)) if std_r > 1e-12 else 0.0

    downside = np.minimum(bar_rets, 0.0)
    down_dev = float(np.sqrt(np.mean(downside**2))) if len(downside) > 0 else 0.0
    sortino = float((mean_r / down_dev) * np.sqrt(bars_yr)) if down_dev > 1e-12 else 0.0

    # Max drawdown (negative decimal, e.g. -0.12 = -12%)
    dd_series = equity_df["drawdown"].to_numpy(dtype="float64")
    max_drawdown = float(-np.max(np.abs(dd_series))) if len(dd_series) > 0 else 0.0

    # Trade-level metrics
    n_trades = len(trades_df)
    if n_trades > 0:
        tr_ret = trades_df["net_ret"].to_numpy(dtype="float64")
        tr_pnl = trades_df["net_pnl"].to_numpy(dtype="float64")
        win_rate = float(np.mean(tr_ret > 0.0))
        gross_wins = float(np.sum(tr_pnl[tr_pnl > 0.0]))
        gross_losses = float(np.abs(np.sum(tr_pnl[tr_pnl < 0.0])))
        if gross_losses > 1e-12:
            profit_factor = float(gross_wins / gross_losses)
        elif gross_wins > 0.0:
            profit_factor = float("inf")
        else:
            profit_factor = 0.0
    else:
        win_rate = 0.0
        profit_factor = 0.0

    # Annualized notional turnover (sum of |position changes| / years)
    if "turnover" in equity_df.columns:
        total_turnover = float(equity_df["turnover"].sum())
        annual_turnover = float(total_turnover / years)
    else:
        annual_turnover = 0.0

    exposure_pct = (
        float((equity_df["position"] > 0).mean() * 100.0)
        if "position" in equity_df.columns
        else 0.0
    )

    auc = float("nan")
    brier = float("nan")
    ece = float("nan")
    if y_true_dir is not None and y_prob is not None:
        yt = np.asarray(y_true_dir, dtype="float64")
        yp = np.asarray(y_prob, dtype="float64")
        mask = np.isfinite(yt) & np.isfinite(yp)
        yt, yp = yt[mask], yp[mask]
        if len(yt) > 10 and len(np.unique(yt)) == 2:
            auc = float(roc_auc_score(yt, yp))
            brier = float(brier_score_loss(yt, np.clip(yp, 0.0, 1.0)))
            ece = compute_ece(yt, yp)

    rmse = float("nan")
    mae = float("nan")
    ic_spearman = float("nan")
    dir_acc = float("nan")
    if y_true_ret is not None and y_pred_ret is not None:
        yr = np.asarray(y_true_ret, dtype="float64")
        pr = np.asarray(y_pred_ret, dtype="float64")
        mask = np.isfinite(yr) & np.isfinite(pr)
        yr, pr = yr[mask], pr[mask]
        if len(yr) > 10:
            rmse = float(root_mean_squared_error(yr, pr))
            mae = float(mean_absolute_error(yr, pr))
            corr = spearmanr(yr, pr).statistic
            ic_spearman = float(corr) if np.isfinite(corr) else 0.0
            dir_acc = float(np.mean((yr > 0.0) == (pr > 0.0)))

    return {
        "net_return": net_return,
        "cagr": cagr,
        "sharpe_ratio": sharpe,
        "sortino_ratio": sortino,
        "max_drawdown": max_drawdown,
        "win_rate": win_rate,
        "profit_factor": profit_factor,
        "turnover": annual_turnover,
        "auc": auc,
        "brier_score": brier,
        "ece": ece,
        "n_trades": float(n_trades),
        "exposure_pct": exposure_pct,
        "rmse": rmse,
        "mae": mae,
        "ic_spearman": ic_spearman,
        "dir_accuracy": dir_acc,
    }


def evaluate_deployment_gate(
    ai_metrics: dict[str, float],
    baselines: dict[str, dict[str, float]],
    max_allowed_drawdown: float = 0.25,
) -> dict[str, Any]:
    """Enforce context.txt rule: reject AI if it does not beat baselines after costs."""
    cash = baselines["cash"]
    ema = baselines["ema_crossover"]
    bnh = baselines["buy_and_hold"]

    checks = [
        {
            "rule": "Beats Cash / No-Trade (Net Return > 0 & Sharpe > 0)",
            "passed": bool(
                ai_metrics["net_return"] > cash["net_return"]
                and ai_metrics["sharpe_ratio"] > cash["sharpe_ratio"]
            ),
            "ai_value": f"Ret={ai_metrics['net_return']:.2%}, Sharpe={ai_metrics['sharpe_ratio']:.2f}",
            "baseline_value": f"Ret={cash['net_return']:.2%}, Sharpe={cash['sharpe_ratio']:.2f}",
        },
        {
            "rule": "Beats EMA Crossover (Sharpe & Net Return)",
            "passed": bool(
                ai_metrics["sharpe_ratio"] > ema["sharpe_ratio"]
                and ai_metrics["net_return"] > ema["net_return"]
            ),
            "ai_value": f"Ret={ai_metrics['net_return']:.2%}, Sharpe={ai_metrics['sharpe_ratio']:.2f}",
            "baseline_value": f"Ret={ema['net_return']:.2%}, Sharpe={ema['sharpe_ratio']:.2f}",
        },
        {
            "rule": "Risk-Adjusted Superiority vs Buy-and-Hold (Sharpe or Lower Drawdown w/ >= Return)",
            "passed": bool(
                (ai_metrics["sharpe_ratio"] > bnh["sharpe_ratio"])
                or (
                    ai_metrics["net_return"] >= bnh["net_return"]
                    and abs(ai_metrics["max_drawdown"]) < abs(bnh["max_drawdown"])
                )
            ),
            "ai_value": f"Sharpe={ai_metrics['sharpe_ratio']:.2f}, MDD={ai_metrics['max_drawdown']:.2%}",
            "baseline_value": f"Sharpe={bnh['sharpe_ratio']:.2f}, MDD={bnh['max_drawdown']:.2%}",
        },
        {
            "rule": f"Drawdown Within Cap (|MDD| <= {max_allowed_drawdown:.0%})",
            "passed": bool(abs(ai_metrics["max_drawdown"]) <= max_allowed_drawdown),
            "ai_value": f"{ai_metrics['max_drawdown']:.2%}",
            "baseline_value": f"<= -{max_allowed_drawdown:.0%}",
        },
        {
            "rule": "Predictive Discrimination Above Random (AUC > 0.50)",
            "passed": bool(np.isfinite(ai_metrics["auc"]) and ai_metrics["auc"] > 0.50),
            "ai_value": f"{ai_metrics['auc']:.4f}",
            "baseline_value": "> 0.5000",
        },
    ]

    approved = all(c["passed"] for c in checks)
    status = "PROMOTE" if approved else "REJECT_USE_BASELINE"
    failed_rules = [c["rule"] for c in checks if not c["passed"]]
    summary = (
        "APPROVED: AI outperformed all cost-adjusted baselines & risk gates."
        if approved
        else f"REJECTED (Do Not Deploy AI): Failed {len(failed_rules)} check(s): {', '.join(failed_rules)}"
    )
    return {
        "approved": approved,
        "status": status,
        "checks": checks,
        "summary": summary,
    }
