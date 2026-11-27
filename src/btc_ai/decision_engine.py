"""Cost-aware trading decision engine (LONG / EXIT / WAIT) and cost model."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class CostModel:
    """Realistic spot trading cost model: fee + half-spread + vol slippage + latency."""

    fee_bps_per_side: float = 10.0
    spread_bps_per_side: float = 2.0
    base_slippage_bps_per_side: float = 3.0
    vol_slippage_multiplier: float = 0.15
    latency_bars: int = 1
    latency_bps: float = 1.5

    @classmethod
    def from_config(cls, cfg: dict[str, Any]) -> "CostModel":
        c = cfg.get("costs", {})
        return cls(
            fee_bps_per_side=float(c.get("fee_bps_per_side", 10.0)),
            spread_bps_per_side=float(c.get("spread_bps_per_side", 2.0)),
            base_slippage_bps_per_side=float(c.get("base_slippage_bps_per_side", 3.0)),
            vol_slippage_multiplier=float(c.get("vol_slippage_multiplier", 0.15)),
            latency_bars=int(c.get("latency_bars", 1)),
            latency_bps=float(c.get("latency_bps", 1.5)),
        )

    def estimate_one_way_cost(
        self,
        atr_pct: float = 0.004,
        live_spread_bps: float | None = None,
    ) -> float:
        """Return estimated one-way transaction cost as decimal return (e.g. 0.0020 = 20 bps)."""
        half_spread = (
            0.5 * float(live_spread_bps)
            if live_spread_bps is not None
            else self.spread_bps_per_side
        )
        vol_slip = self.vol_slippage_multiplier * max(float(atr_pct), 0.0) * 10000.0
        total_bps = (
            self.fee_bps_per_side
            + half_spread
            + self.base_slippage_bps_per_side
            + vol_slip
            + self.latency_bps
        )
        return total_bps / 10000.0

    def estimate_round_trip_cost(
        self,
        atr_pct: float = 0.004,
        live_spread_bps: float | None = None,
    ) -> float:
        """Return estimated round-trip (entry + exit) cost as decimal return."""
        return 2.0 * self.estimate_one_way_cost(
            atr_pct=atr_pct, live_spread_bps=live_spread_bps
        )


@dataclass
class TradingDecisionEngine:
    """Cost- and uncertainty-aware decision engine outputting LONG / EXIT / WAIT."""

    cost_model: CostModel
    uncertainty_k: float = 0.5
    safety_margin_bps: float = 5.0
    entry_edge_bps: float = 0.0
    exit_return_bps: float = -5.0
    exit_buffer_bps: float = 2.0
    min_prob_long: float = 0.52
    min_hold_bars: int = 2

    @classmethod
    def from_config(
        cls,
        cfg: dict[str, Any],
        cost_model: CostModel | None = None,
    ) -> "TradingDecisionEngine":
        d = cfg.get("decision", {})
        cm = cost_model if cost_model is not None else CostModel.from_config(cfg)
        return cls(
            cost_model=cm,
            uncertainty_k=float(d.get("uncertainty_k", 0.5)),
            safety_margin_bps=float(d.get("safety_margin_bps", 5.0)),
            entry_edge_bps=float(d.get("entry_edge_bps", 0.0)),
            exit_return_bps=float(d.get("exit_return_bps", -5.0)),
            exit_buffer_bps=float(d.get("exit_buffer_bps", 2.0)),
            min_prob_long=float(d.get("min_prob_long", 0.52)),
            min_hold_bars=int(d.get("min_hold_bars", 2)),
        )

    def evaluate(
        self,
        predicted_return: float,
        uncertainty: float,
        prob_up: float,
        atr_pct: float,
        position_open: bool,
        bars_held: int = 0,
        risk_exit_triggered: bool = False,
        risk_exit_reason: str = "",
        entry_allowed: bool = True,
        entry_block_reason: str = "",
        live_spread_bps: float | None = None,
    ) -> dict[str, Any]:
        """Evaluate expected net return after costs, uncertainty & safety margin -> LONG/EXIT/WAIT."""
        est_cost = self.cost_model.estimate_round_trip_cost(
            atr_pct=atr_pct, live_spread_bps=live_spread_bps
        )
        expected_net_return = float(predicted_return) - est_cost
        uncertainty_penalty = self.uncertainty_k * max(float(uncertainty), 0.0)
        safety_margin = self.safety_margin_bps / 10000.0
        risk_adjusted_edge = expected_net_return - uncertainty_penalty - safety_margin

        entry_edge = self.entry_edge_bps / 10000.0
        exit_ret = self.exit_return_bps / 10000.0
        exit_buf = self.exit_buffer_bps / 10000.0

        decision = "WAIT"
        reason = "Insufficient cost-adjusted edge"

        if position_open:
            if risk_exit_triggered:
                decision = "EXIT"
                reason = risk_exit_reason or "Risk management exit triggered"
            elif bars_held >= self.min_hold_bars and (
                predicted_return < exit_ret
                or risk_adjusted_edge < -exit_buf
                or prob_up < (1.0 - self.min_prob_long)
            ):
                decision = "EXIT"
                reason = "Forecast reversed below exit threshold"
            else:
                decision = "WAIT"
                reason = "Hold existing LONG position"
        else:
            if not entry_allowed:
                decision = "WAIT"
                reason = entry_block_reason or "Blocked by risk constraints"
            elif risk_adjusted_edge > entry_edge and prob_up >= self.min_prob_long:
                decision = "LONG"
                reason = "Positive risk-adjusted edge after costs & safety margin"
            else:
                decision = "WAIT"
                reason = "Edge or probability below LONG hurdle"

        return {
            "predicted_return": float(predicted_return),
            "estimated_cost": float(est_cost),
            "expected_net_return": float(expected_net_return),
            "uncertainty": float(uncertainty),
            "uncertainty_penalty": float(uncertainty_penalty),
            "safety_margin": float(safety_margin),
            "risk_adjusted_edge": float(risk_adjusted_edge),
            "prob_up": float(prob_up),
            "decision": decision,
            "reason": reason,
        }
