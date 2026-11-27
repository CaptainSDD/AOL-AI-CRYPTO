"""Risk management engine: volatility-targeted sizing, drawdown guards, and constraints."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from .config import BARS_PER_YEAR


@dataclass
class RiskManager:
    """Stateful risk manager enforcing position sizing, stop-loss, cooldown, and drawdown limits."""

    initial_capital: float = 10000.0
    max_position_pct: float = 1.0
    target_annual_vol: float = 0.35
    soft_drawdown_pct: float = 0.10
    hard_drawdown_pct: float = 0.20
    cooldown_bars_after_exit: int = 1
    max_daily_trades: int = 12
    stop_loss_pct: float = 0.025
    take_profit_pct: float = 0.05

    peak_equity: float = field(init=False)
    current_drawdown: float = field(init=False, default=0.0)
    cooldown_remaining: int = field(init=False, default=0)
    current_day: object = field(init=False, default=None)
    trades_today: int = field(init=False, default=0)

    def __post_init__(self) -> None:
        self.reset()

    @classmethod
    def from_config(cls, cfg: dict[str, Any]) -> "RiskManager":
        r = cfg.get("risk", {})
        return cls(
            initial_capital=float(r.get("initial_capital", 10000.0)),
            max_position_pct=float(r.get("max_position_pct", 1.0)),
            target_annual_vol=float(r.get("target_annual_vol", 0.35)),
            soft_drawdown_pct=float(r.get("soft_drawdown_pct", 0.10)),
            hard_drawdown_pct=float(r.get("hard_drawdown_pct", 0.20)),
            cooldown_bars_after_exit=int(r.get("cooldown_bars_after_exit", 1)),
            max_daily_trades=int(r.get("max_daily_trades", 12)),
            stop_loss_pct=float(r.get("stop_loss_pct", 0.025)),
            take_profit_pct=float(r.get("take_profit_pct", 0.05)),
        )

    def reset(self) -> None:
        """Reset stateful risk counters before a fresh simulation."""
        self.peak_equity = float(self.initial_capital)
        self.current_drawdown = 0.0
        self.cooldown_remaining = 0
        self.current_day = None
        self.trades_today = 0

    def update_bar(self, equity: float, timestamp: pd.Timestamp) -> float:
        """Update peak equity, current drawdown (positive magnitude), daily counter, and cooldown."""
        if equity > self.peak_equity:
            self.peak_equity = float(equity)
        self.current_drawdown = (
            max(0.0, (self.peak_equity - float(equity)) / self.peak_equity)
            if self.peak_equity > 0
            else 0.0
        )
        day = pd.Timestamp(timestamp).date()
        if self.current_day != day:
            self.current_day = day
            self.trades_today = 0
        if self.cooldown_remaining > 0:
            self.cooldown_remaining -= 1
        return self.current_drawdown

    def on_entry(self) -> None:
        self.trades_today += 1

    def on_exit(self) -> None:
        self.cooldown_remaining = max(self.cooldown_remaining, self.cooldown_bars_after_exit)

    def check_entry_constraints(self) -> tuple[bool, str]:
        """Check whether opening a new LONG position is permitted."""
        if self.current_drawdown >= self.hard_drawdown_pct:
            return False, f"Hard drawdown circuit breaker ({self.current_drawdown:.1%})"
        if self.cooldown_remaining > 0:
            return False, f"Post-exit cooldown active ({self.cooldown_remaining} bars)"
        if self.trades_today >= self.max_daily_trades:
            return False, f"Max daily trades reached ({self.max_daily_trades})"
        return True, "OK"

    def check_exit_triggers(
        self,
        entry_price: float,
        current_price: float,
    ) -> tuple[bool, str]:
        """Check stop-loss, take-profit, and hard drawdown breach on an active position."""
        if self.current_drawdown >= self.hard_drawdown_pct:
            return True, f"Hard drawdown breach ({self.current_drawdown:.1%})"
        if entry_price > 0:
            trade_ret = current_price / entry_price - 1.0
            if trade_ret <= -self.stop_loss_pct:
                return True, f"Stop-loss hit ({trade_ret:.2%})"
            if trade_ret >= self.take_profit_pct:
                return True, f"Take-profit hit ({trade_ret:.2%})"
        return False, ""

    def compute_position_size(
        self,
        rv_bar: float,
        risk_adjusted_edge: float,
        uncertainty: float,
        interval: str = "15m",
    ) -> float:
        """Compute volatility-targeted, confidence- and drawdown-scaled position fraction [0, max]."""
        if self.current_drawdown >= self.hard_drawdown_pct:
            return 0.0

        bars_yr = BARS_PER_YEAR[interval]
        ann_vol = max(float(rv_bar), 1e-4) * np.sqrt(bars_yr)
        vol_scale = min(1.0, self.target_annual_vol / ann_vol)

        conf_ratio = max(float(risk_adjusted_edge), 0.0) / max(float(uncertainty), 1e-4)
        conf_scale = float(np.clip(0.35 + 0.65 * min(conf_ratio, 1.0), 0.25, 1.0))

        if self.current_drawdown >= self.soft_drawdown_pct:
            dd_scale = 0.5
        else:
            dd_scale = 1.0

        target_frac = self.max_position_pct * vol_scale * conf_scale * dd_scale
        return float(np.clip(target_frac, 0.0, self.max_position_pct))
