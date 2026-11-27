"""ML model suite: Logistic, Ridge, LightGBM (primary), XGBoost, PyTorch GRU & Transformer."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import xgboost as xgb
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from torch.utils.data import DataLoader, TensorDataset

from .config import seed_everything


def _internal_chronological_split(
    n: int,
    val_frac: float = 0.15,
    purge_gap: int = 4,
) -> tuple[np.ndarray, np.ndarray]:
    """Chronological internal train/val split with purge gap for early stopping & calibration."""
    split_idx = int(np.floor(n * (1.0 - val_frac)))
    fit_end = max(30, split_idx - purge_gap)
    val_start = max(fit_end + purge_gap, split_idx)
    if val_start >= n - 10:
        fit_end = max(30, int(n * 0.80) - purge_gap)
        val_start = min(n - 1, fit_end + purge_gap)
    return np.arange(0, fit_end), np.arange(val_start, n)


def _fit_platt_calibrator(scores: np.ndarray, y_binary: np.ndarray) -> LogisticRegression | None:
    """Fit 1D Platt sigmoid calibration on internal chronological validation tail."""
    s = np.asarray(scores, dtype="float64").reshape(-1, 1)
    y = np.asarray(y_binary, dtype="int64")
    mask = np.isfinite(s[:, 0]) & np.isfinite(y)
    s, y = s[mask], y[mask]
    if len(y) < 20 or len(np.unique(y)) < 2 or np.std(s) < 1e-12:
        return None
    cal = LogisticRegression(C=1.0, max_iter=500)
    cal.fit(s, y)
    return cal


def _apply_platt(
    cal: LogisticRegression | None,
    scores: np.ndarray,
    fallback_probs: np.ndarray,
) -> np.ndarray:
    if cal is None:
        return np.clip(fallback_probs, 0.01, 0.99)
    s = np.nan_to_num(np.asarray(scores, dtype="float64"), nan=0.0).reshape(-1, 1)
    probs = cal.predict_proba(s)[:, 1]
    return np.clip(probs, 0.01, 0.99)


def _sigmoid(x: np.ndarray) -> np.ndarray:
    x_clip = np.clip(x, -20.0, 20.0)
    return 1.0 / (1.0 + np.exp(-x_clip))


class BaseBTCModel(ABC):
    """Unified interface for all return, uncertainty, and direction models."""

    name: str = "BaseBTCModel"

    def __init__(self, random_seed: int = 42) -> None:
        self.random_seed = int(random_seed)
        self.feature_names_: list[str] = []
        self.feature_importances_: np.ndarray | None = None

    @staticmethod
    def _to_array(X: pd.DataFrame | np.ndarray) -> np.ndarray:
        return np.asarray(X, dtype="float64")

    @abstractmethod
    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "BaseBTCModel":
        raise NotImplementedError

    @abstractmethod
    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        raise NotImplementedError


class LogisticRegressionModel(BaseBTCModel):
    """Baseline classification model with Platt calibration and conditional return mapping."""

    name = "LogisticRegression"

    def __init__(self, c_reg: float = 0.2, random_seed: int = 42) -> None:
        super().__init__(random_seed=random_seed)
        self.c_reg = c_reg
        self.pipe = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                ("clf", LogisticRegression(C=self.c_reg, max_iter=1000, random_state=self.random_seed)),
            ]
        )
        self.calibrator_: LogisticRegression | None = None
        self.mu_up_: float = 0.002
        self.mu_down_: float = -0.002
        self.base_sigma_: float = 0.006
        self.atr_idx_: int | None = None
        self.train_atr_mean_: float = 0.004

    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "LogisticRegressionModel":
        if isinstance(X_train, pd.DataFrame):
            self.feature_names_ = list(X_train.columns)
            if "atr14_pct" in self.feature_names_:
                self.atr_idx_ = self.feature_names_.index("atr14_pct")

        X_arr = self._to_array(X_train)
        y_ret = np.asarray(y_ret_train, dtype="float64")
        y_clf = (
            (y_ret > 0.0).astype("int64")
            if y_clf_train is None
            else np.asarray(y_clf_train, dtype="int64")
        )

        fit_idx, cal_idx = _internal_chronological_split(len(X_arr), 0.15, horizon_bars)
        self.pipe.fit(X_arr[fit_idx], y_clf[fit_idx])

        cal_logits = self.pipe.decision_function(X_arr[cal_idx])
        self.calibrator_ = _fit_platt_calibrator(cal_logits, y_clf[cal_idx])

        # Conditional expected return mapping estimated strictly on fit split
        y_fit = y_ret[fit_idx]
        pos = y_fit[y_fit > 0.0]
        neg = y_fit[y_fit <= 0.0]
        self.mu_up_ = float(np.mean(pos)) if len(pos) > 0 else 0.002
        self.mu_down_ = float(np.mean(neg)) if len(neg) > 0 else -0.002
        self.base_sigma_ = float(max(np.std(y_fit), 1e-4))
        if self.atr_idx_ is not None:
            atr_vals = X_arr[fit_idx, self.atr_idx_]
            self.train_atr_mean_ = float(np.nanmean(atr_vals)) if np.isfinite(atr_vals).any() else 0.004

        coefs = np.abs(self.pipe.named_steps["clf"].coef_[0])
        self.feature_importances_ = coefs
        return self

    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        X_arr = self._to_array(X)
        logits = self.pipe.decision_function(X_arr)
        raw_probs = _sigmoid(logits)
        prob_up = _apply_platt(self.calibrator_, logits, raw_probs)
        pred_ret = prob_up * self.mu_up_ + (1.0 - prob_up) * self.mu_down_

        if self.atr_idx_ is not None and self.train_atr_mean_ > 1e-6:
            atr = np.nan_to_num(X_arr[:, self.atr_idx_], nan=self.train_atr_mean_)
            vol_scale = np.clip(atr / self.train_atr_mean_, 0.5, 2.5)
        else:
            vol_scale = np.ones(len(X_arr))
        uncertainty = np.maximum(self.base_sigma_ * vol_scale, 1e-4)

        return pd.DataFrame(
            {
                "predicted_return": pred_ret,
                "uncertainty": uncertainty,
                "prob_up": prob_up,
                "q10": pred_ret - 1.2815 * uncertainty,
                "q50": pred_ret,
                "q90": pred_ret + 1.2815 * uncertainty,
            }
        )


class RidgeRegressionModel(BaseBTCModel):
    """Linear / Ridge regression baseline with volatility-scaled residual uncertainty."""

    name = "RidgeRegression"

    def __init__(self, alpha: float = 200.0, random_seed: int = 42) -> None:
        super().__init__(random_seed=random_seed)
        self.alpha = alpha
        self.pipe = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
                ("reg", Ridge(alpha=self.alpha, random_state=self.random_seed)),
            ]
        )
        self.calibrator_: LogisticRegression | None = None
        self.base_sigma_: float = 0.006
        self.atr_idx_: int | None = None
        self.train_atr_mean_: float = 0.004

    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "RidgeRegressionModel":
        if isinstance(X_train, pd.DataFrame):
            self.feature_names_ = list(X_train.columns)
            if "atr14_pct" in self.feature_names_:
                self.atr_idx_ = self.feature_names_.index("atr14_pct")

        X_arr = self._to_array(X_train)
        y_ret = np.asarray(y_ret_train, dtype="float64")
        y_clf = (
            (y_ret > 0.0).astype("int64")
            if y_clf_train is None
            else np.asarray(y_clf_train, dtype="int64")
        )

        fit_idx, cal_idx = _internal_chronological_split(len(X_arr), 0.15, horizon_bars)
        self.pipe.fit(X_arr[fit_idx], y_ret[fit_idx])

        cal_pred = self.pipe.predict(X_arr[cal_idx])
        resid = y_ret[cal_idx] - cal_pred
        self.base_sigma_ = float(max(np.std(resid), 1e-4))
        self.calibrator_ = _fit_platt_calibrator(cal_pred / self.base_sigma_, y_clf[cal_idx])

        if self.atr_idx_ is not None:
            atr_vals = X_arr[fit_idx, self.atr_idx_]
            self.train_atr_mean_ = float(np.nanmean(atr_vals)) if np.isfinite(atr_vals).any() else 0.004

        self.feature_importances_ = np.abs(self.pipe.named_steps["reg"].coef_)
        return self

    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        X_arr = self._to_array(X)
        pred_ret = self.pipe.predict(X_arr)
        if self.atr_idx_ is not None and self.train_atr_mean_ > 1e-6:
            atr = np.nan_to_num(X_arr[:, self.atr_idx_], nan=self.train_atr_mean_)
            vol_scale = np.clip(atr / self.train_atr_mean_, 0.5, 2.5)
        else:
            vol_scale = np.ones(len(X_arr))
        uncertainty = np.maximum(self.base_sigma_ * vol_scale, 1e-4)

        raw_prob = _sigmoid(pred_ret / uncertainty)
        prob_up = _apply_platt(self.calibrator_, pred_ret / self.base_sigma_, raw_prob)

        return pd.DataFrame(
            {
                "predicted_return": pred_ret,
                "uncertainty": uncertainty,
                "prob_up": prob_up,
                "q10": pred_ret - 1.2815 * uncertainty,
                "q50": pred_ret,
                "q90": pred_ret + 1.2815 * uncertainty,
            }
        )


class LightGBMModel(BaseBTCModel):
    """Primary candidate: LightGBM regression + quantile uncertainty + calibrated classifier."""

    name = "LightGBM"

    def __init__(
        self,
        n_estimators: int = 400,
        learning_rate: float = 0.03,
        num_leaves: int = 15,
        max_depth: int = 4,
        min_child_samples: int = 100,
        random_seed: int = 42,
    ) -> None:
        super().__init__(random_seed=random_seed)
        self.n_estimators = n_estimators
        self.learning_rate = learning_rate
        self.num_leaves = num_leaves
        self.max_depth = max_depth
        self.min_child_samples = min_child_samples

        self.mean_model_: lgb.LGBMRegressor | None = None
        self.q10_model_: lgb.LGBMRegressor | None = None
        self.q50_model_: lgb.LGBMRegressor | None = None
        self.q90_model_: lgb.LGBMRegressor | None = None
        self.clf_model_: lgb.LGBMClassifier | None = None
        self.calibrator_: LogisticRegression | None = None
        self.min_sigma_: float = 1e-4

    def _base_params(self) -> dict[str, Any]:
        return {
            "learning_rate": self.learning_rate,
            "num_leaves": self.num_leaves,
            "max_depth": self.max_depth,
            "min_child_samples": self.min_child_samples,
            "subsample": 0.8,
            "subsample_freq": 1,
            "colsample_bytree": 0.8,
            "reg_alpha": 1.0,
            "reg_lambda": 5.0,
            "random_state": self.random_seed,
            "n_jobs": -1,
            "verbosity": -1,
        }

    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "LightGBMModel":
        if isinstance(X_train, pd.DataFrame):
            self.feature_names_ = list(X_train.columns)
        X_arr = self._to_array(X_train)
        y_ret = np.asarray(y_ret_train, dtype="float64")
        y_clf = (
            (y_ret > 0.0).astype("int64")
            if y_clf_train is None
            else np.asarray(y_clf_train, dtype="int64")
        )

        fit_idx, val_idx = _internal_chronological_split(len(X_arr), 0.15, horizon_bars)
        X_fit, y_fit_raw, yc_fit = X_arr[fit_idx], y_ret[fit_idx], y_clf[fit_idx]
        X_val, y_val_raw, yc_val = X_arr[val_idx], y_ret[val_idx], y_clf[val_idx]
        # Scale regression targets to bps (*10000) so L1/L2 regularization acts on well-conditioned gradients
        y_fit = y_fit_raw * 10000.0
        y_val = y_val_raw * 10000.0
        self.min_sigma_ = float(max(0.1 * np.std(y_fit_raw), 1e-4))

        params = self._base_params()
        cb = [lgb.early_stopping(30, verbose=False)]

        self.mean_model_ = lgb.LGBMRegressor(
            objective="regression", n_estimators=self.n_estimators, **params
        )
        self.mean_model_.fit(X_fit, y_fit, eval_X=X_val, eval_y=y_val, callbacks=cb)

        q_n_est = max(150, self.n_estimators // 2)
        self.q10_model_ = lgb.LGBMRegressor(
            objective="quantile", alpha=0.10, n_estimators=q_n_est, **params
        )
        self.q10_model_.fit(X_fit, y_fit, eval_X=X_val, eval_y=y_val, callbacks=cb)

        self.q50_model_ = lgb.LGBMRegressor(
            objective="quantile", alpha=0.50, n_estimators=q_n_est, **params
        )
        self.q50_model_.fit(X_fit, y_fit, eval_X=X_val, eval_y=y_val, callbacks=cb)

        self.q90_model_ = lgb.LGBMRegressor(
            objective="quantile", alpha=0.90, n_estimators=q_n_est, **params
        )
        self.q90_model_.fit(X_fit, y_fit, eval_X=X_val, eval_y=y_val, callbacks=cb)

        self.clf_model_ = lgb.LGBMClassifier(
            objective="binary", n_estimators=self.n_estimators, **params
        )
        self.clf_model_.fit(X_fit, yc_fit, eval_X=X_val, eval_y=yc_val, callbacks=cb)

        raw_val_prob = self.clf_model_.predict_proba(X_val)[:, 1]
        raw_val_logit = np.log(np.clip(raw_val_prob, 1e-5, 1 - 1e-5) / (1.0 - np.clip(raw_val_prob, 1e-5, 1 - 1e-5)))
        self.calibrator_ = _fit_platt_calibrator(raw_val_logit, yc_val)

        self.feature_importances_ = self.mean_model_.booster_.feature_importance(
            importance_type="gain"
        )
        return self

    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        X_arr = self._to_array(X)
        pred_ret = self.mean_model_.predict(X_arr) / 10000.0
        q10 = self.q10_model_.predict(X_arr) / 10000.0
        q50 = self.q50_model_.predict(X_arr) / 10000.0
        q90 = self.q90_model_.predict(X_arr) / 10000.0

        q_stack = np.sort(np.vstack([q10, q50, q90]), axis=0)
        q10_s, q50_s, q90_s = q_stack[0], q_stack[1], q_stack[2]
        uncertainty = np.maximum((q90_s - q10_s) / 2.5631, self.min_sigma_)

        raw_prob = self.clf_model_.predict_proba(X_arr)[:, 1]
        raw_logit = np.log(
            np.clip(raw_prob, 1e-5, 1 - 1e-5) / (1.0 - np.clip(raw_prob, 1e-5, 1 - 1e-5))
        )
        prob_up = _apply_platt(self.calibrator_, raw_logit, raw_prob)

        return pd.DataFrame(
            {
                "predicted_return": pred_ret,
                "uncertainty": uncertainty,
                "prob_up": prob_up,
                "q10": q10_s,
                "q50": q50_s,
                "q90": q90_s,
            }
        )


class XGBoostModel(BaseBTCModel):
    """XGBoost comparison model with quantile uncertainty and calibrated classification."""

    name = "XGBoost"

    def __init__(
        self,
        n_estimators: int = 400,
        learning_rate: float = 0.03,
        max_depth: int = 4,
        min_child_weight: int = 50,
        random_seed: int = 42,
    ) -> None:
        super().__init__(random_seed=random_seed)
        self.n_estimators = n_estimators
        self.learning_rate = learning_rate
        self.max_depth = max_depth
        self.min_child_weight = min_child_weight

        self.mean_model_: xgb.XGBRegressor | None = None
        self.q10_model_: xgb.XGBRegressor | None = None
        self.q90_model_: xgb.XGBRegressor | None = None
        self.clf_model_: xgb.XGBClassifier | None = None
        self.calibrator_: LogisticRegression | None = None
        self.min_sigma_: float = 1e-4

    def _base_params(self) -> dict[str, Any]:
        return {
            "learning_rate": self.learning_rate,
            "max_depth": self.max_depth,
            "min_child_weight": self.min_child_weight,
            "subsample": 0.8,
            "colsample_bytree": 0.8,
            "reg_alpha": 1.0,
            "reg_lambda": 5.0,
            "tree_method": "hist",
            "random_state": self.random_seed,
            "n_jobs": -1,
            "early_stopping_rounds": 30,
        }

    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "XGBoostModel":
        if isinstance(X_train, pd.DataFrame):
            self.feature_names_ = list(X_train.columns)
        X_arr = self._to_array(X_train)
        y_ret = np.asarray(y_ret_train, dtype="float64")
        y_clf = (
            (y_ret > 0.0).astype("int64")
            if y_clf_train is None
            else np.asarray(y_clf_train, dtype="int64")
        )

        fit_idx, val_idx = _internal_chronological_split(len(X_arr), 0.15, horizon_bars)
        X_fit, y_fit_raw, yc_fit = X_arr[fit_idx], y_ret[fit_idx], y_clf[fit_idx]
        X_val, y_val_raw, yc_val = X_arr[val_idx], y_ret[val_idx], y_clf[val_idx]
        y_fit = y_fit_raw * 10000.0
        y_val = y_val_raw * 10000.0
        self.min_sigma_ = float(max(0.1 * np.std(y_fit_raw), 1e-4))

        params = self._base_params()
        self.mean_model_ = xgb.XGBRegressor(
            objective="reg:squarederror",
            eval_metric="rmse",
            n_estimators=self.n_estimators,
            **params,
        )
        self.mean_model_.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)

        q_est = max(150, self.n_estimators // 2)
        self.q10_model_ = xgb.XGBRegressor(
            objective="reg:quantileerror",
            quantile_alpha=0.10,
            n_estimators=q_est,
            **params,
        )
        self.q10_model_.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)

        self.q90_model_ = xgb.XGBRegressor(
            objective="reg:quantileerror",
            quantile_alpha=0.90,
            n_estimators=q_est,
            **params,
        )
        self.q90_model_.fit(X_fit, y_fit, eval_set=[(X_val, y_val)], verbose=False)

        self.clf_model_ = xgb.XGBClassifier(
            objective="binary:logistic",
            eval_metric="logloss",
            n_estimators=self.n_estimators,
            **params,
        )
        self.clf_model_.fit(X_fit, yc_fit, eval_set=[(X_val, yc_val)], verbose=False)

        raw_val_prob = self.clf_model_.predict_proba(X_val)[:, 1]
        raw_val_logit = np.log(
            np.clip(raw_val_prob, 1e-5, 1 - 1e-5) / (1.0 - np.clip(raw_val_prob, 1e-5, 1 - 1e-5))
        )
        self.calibrator_ = _fit_platt_calibrator(raw_val_logit, yc_val)
        self.feature_importances_ = self.mean_model_.feature_importances_
        return self

    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        X_arr = self._to_array(X)
        pred_ret = self.mean_model_.predict(X_arr) / 10000.0
        q10 = self.q10_model_.predict(X_arr) / 10000.0
        q90 = self.q90_model_.predict(X_arr) / 10000.0
        q_lo = np.minimum(q10, q90)
        q_hi = np.maximum(q10, q90)
        uncertainty = np.maximum((q_hi - q_lo) / 2.5631, self.min_sigma_)

        raw_prob = self.clf_model_.predict_proba(X_arr)[:, 1]
        raw_logit = np.log(
            np.clip(raw_prob, 1e-5, 1 - 1e-5) / (1.0 - np.clip(raw_prob, 1e-5, 1 - 1e-5))
        )
        prob_up = _apply_platt(self.calibrator_, raw_logit, raw_prob)

        return pd.DataFrame(
            {
                "predicted_return": pred_ret,
                "uncertainty": uncertainty,
                "prob_up": prob_up,
                "q10": q_lo,
                "q50": pred_ret,
                "q90": q_hi,
            }
        )


def _build_causal_sequences(X_scaled: np.ndarray, seq_len: int) -> np.ndarray:
    """Build causal sliding windows (N, seq_len, F) by left-padding row 0 without leakage."""
    pad = np.repeat(X_scaled[:1], seq_len - 1, axis=0)
    padded = np.vstack([pad, X_scaled])
    windows = np.lib.stride_tricks.sliding_window_view(padded, window_shape=seq_len, axis=0)
    # sliding_window_view gives (N, F, seq_len) -> transpose to (N, seq_len, F)
    return np.ascontiguousarray(np.transpose(windows, (0, 2, 1)), dtype=np.float32)


class _GRUNet(nn.Module):
    def __init__(
        self,
        input_dim: int,
        hidden_size: int = 32,
        num_layers: int = 2,
        dropout: float = 0.2,
        cell_type: str = "GRU",
    ) -> None:
        super().__init__()
        rnn_cls = nn.LSTM if cell_type.upper() == "LSTM" else nn.GRU
        self.rnn = rnn_cls(
            input_size=input_dim,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.head = nn.Linear(hidden_size, 3)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.rnn(x)
        return self.head(out[:, -1, :])


class _TransformerNet(nn.Module):
    def __init__(
        self,
        input_dim: int,
        d_model: int = 32,
        nhead: int = 4,
        num_layers: int = 2,
        seq_len: int = 16,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        self.proj = nn.Linear(input_dim, d_model)
        self.pos_emb = nn.Parameter(torch.randn(1, seq_len, d_model) * 0.02)
        enc_layer = nn.TransformerEncoderLayer(
            d_model=d_model,
            nhead=nhead,
            dim_feedforward=d_model * 2,
            dropout=dropout,
            batch_first=True,
            activation="gelu",
        )
        self.encoder = nn.TransformerEncoder(enc_layer, num_layers=num_layers)
        self.norm = nn.LayerNorm(d_model)
        self.head = nn.Linear(d_model, 3)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.proj(x) + self.pos_emb[:, : x.size(1), :]
        h = self.norm(self.encoder(h))
        return self.head(h[:, -1, :])


class _BaseTorchSequenceModel(BaseBTCModel):
    """Shared training loop, causal windowing, uncertainty head, and calibration for PyTorch models."""

    def __init__(
        self,
        seq_len: int = 16,
        batch_size: int = 1024,
        max_epochs: int = 6,
        patience: int = 2,
        lr: float = 1e-3,
        random_seed: int = 42,
    ) -> None:
        super().__init__(random_seed=random_seed)
        self.seq_len = int(seq_len)
        self.batch_size = int(batch_size)
        self.max_epochs = int(max_epochs)
        self.patience = int(patience)
        self.lr = float(lr)

        self.imputer_ = SimpleImputer(strategy="median")
        self.scaler_ = StandardScaler()
        self.net_: nn.Module | None = None
        self.calibrator_: LogisticRegression | None = None
        self.base_sigma_: float = 0.006
        self.device_ = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    @abstractmethod
    def _build_net(self, input_dim: int) -> nn.Module:
        raise NotImplementedError

    def _transform_X(self, X: pd.DataFrame | np.ndarray, fit: bool = False) -> np.ndarray:
        arr = self._to_array(X)
        if fit:
            arr = self.imputer_.fit_transform(arr)
            arr = self.scaler_.fit_transform(arr)
        else:
            arr = self.imputer_.transform(arr)
            arr = self.scaler_.transform(arr)
        return np.clip(arr, -5.0, 5.0).astype(np.float32)

    def fit(
        self,
        X_train: pd.DataFrame | np.ndarray,
        y_ret_train: np.ndarray,
        y_clf_train: np.ndarray | None = None,
        horizon_bars: int = 4,
    ) -> "_BaseTorchSequenceModel":
        seed_everything(self.random_seed)
        if isinstance(X_train, pd.DataFrame):
            self.feature_names_ = list(X_train.columns)

        y_ret = np.asarray(y_ret_train, dtype="float64")
        y_clf = (
            (y_ret > 0.0).astype("float32")
            if y_clf_train is None
            else np.asarray(y_clf_train, dtype="float32")
        )

        fit_idx, val_idx = _internal_chronological_split(len(y_ret), 0.15, horizon_bars)
        X_arr = self._to_array(X_train)

        # Fit imputer/scaler strictly on fit_idx only
        X_fit_scaled = self._transform_X(X_arr[fit_idx], fit=True)
        X_all_scaled = self._transform_X(X_arr, fit=False)

        seqs_all = _build_causal_sequences(X_all_scaled, self.seq_len)
        seqs_fit = seqs_all[fit_idx]
        seqs_val = seqs_all[val_idx]

        # Scale returns to percentage points (*100) for stable NN gradients
        y_fit_pct = (y_ret[fit_idx] * 100.0).astype(np.float32)
        y_val_pct = (y_ret[val_idx] * 100.0).astype(np.float32)
        yc_fit = y_clf[fit_idx]
        yc_val = y_clf[val_idx]

        self.net_ = self._build_net(X_fit_scaled.shape[1]).to(self.device_)
        optimizer = torch.optim.AdamW(self.net_.parameters(), lr=self.lr, weight_decay=1e-4)
        huber = nn.SmoothL1Loss(beta=0.5)
        bce = nn.BCEWithLogitsLoss()

        train_ds = TensorDataset(
            torch.from_numpy(seqs_fit),
            torch.from_numpy(y_fit_pct),
            torch.from_numpy(yc_fit),
        )
        train_loader = DataLoader(train_ds, batch_size=self.batch_size, shuffle=True)

        X_val_t = torch.from_numpy(seqs_val).to(self.device_)
        y_val_t = torch.from_numpy(y_val_pct).to(self.device_)
        yc_val_t = torch.from_numpy(yc_val).to(self.device_)

        best_loss = float("inf")
        best_state = {k: v.detach().cpu().clone() for k, v in self.net_.state_dict().items()}
        wait = 0

        for _ in range(self.max_epochs):
            self.net_.train()
            for bx, by, byc in train_loader:
                bx = bx.to(self.device_)
                by = by.to(self.device_)
                byc = byc.to(self.device_)
                optimizer.zero_grad()
                out = self.net_(bx)
                pred_pct, log_var, logit_up = out[:, 0], out[:, 1], out[:, 2]
                var = torch.exp(torch.clamp(log_var, -6.0, 4.0)) + 1e-4
                nll = 0.5 * (torch.log(var) + ((by - pred_pct) ** 2) / var).mean()
                loss = huber(pred_pct, by) + 0.3 * bce(logit_up, byc) + 0.05 * nll
                loss.backward()
                torch.nn.utils.clip_grad_norm_(self.net_.parameters(), 1.0)
                optimizer.step()

            self.net_.eval()
            with torch.no_grad():
                vout = self.net_(X_val_t)
                vloss = float(
                    huber(vout[:, 0], y_val_t).item() + 0.3 * bce(vout[:, 2], yc_val_t).item()
                )
            if vloss < best_loss - 1e-5:
                best_loss = vloss
                best_state = {k: v.detach().cpu().clone() for k, v in self.net_.state_dict().items()}
                wait = 0
            else:
                wait += 1
                if wait >= self.patience:
                    break

        self.net_.load_state_dict(best_state)
        self.net_.eval()
        with torch.no_grad():
            vout = self.net_(X_val_t).cpu().numpy()
        val_pred_ret = vout[:, 0] / 100.0
        self.base_sigma_ = float(max(np.std(y_ret[val_idx] - val_pred_ret), 1e-4))
        self.calibrator_ = _fit_platt_calibrator(vout[:, 2], yc_val.astype("int64"))
        return self

    def predict_bundle(self, X: pd.DataFrame | np.ndarray) -> pd.DataFrame:
        X_scaled = self._transform_X(X, fit=False)
        seqs = _build_causal_sequences(X_scaled, self.seq_len)
        self.net_.eval()
        preds_list = []
        with torch.no_grad():
            for start in range(0, len(seqs), 2048):
                bx = torch.from_numpy(seqs[start : start + 2048]).to(self.device_)
                preds_list.append(self.net_(bx).cpu().numpy())
        out = np.vstack(preds_list)

        pred_ret = out[:, 0].astype("float64") / 100.0
        sigma_pct = np.sqrt(np.exp(np.clip(out[:, 1], -6.0, 4.0)))
        uncertainty = np.maximum(0.5 * (sigma_pct / 100.0) + 0.5 * self.base_sigma_, 1e-4)
        raw_logits = out[:, 2].astype("float64")
        prob_up = _apply_platt(self.calibrator_, raw_logits, _sigmoid(raw_logits))

        return pd.DataFrame(
            {
                "predicted_return": pred_ret,
                "uncertainty": uncertainty,
                "prob_up": prob_up,
                "q10": pred_ret - 1.2815 * uncertainty,
                "q50": pred_ret,
                "q90": pred_ret + 1.2815 * uncertainty,
            }
        )


class SequenceGRUModel(_BaseTorchSequenceModel):
    """PyTorch 2-layer GRU/LSTM temporal sequence experiment."""

    name = "PyTorch_GRU"

    def __init__(
        self,
        cell_type: str = "GRU",
        hidden_size: int = 32,
        seq_len: int = 16,
        max_epochs: int = 6,
        random_seed: int = 42,
    ) -> None:
        super().__init__(seq_len=seq_len, max_epochs=max_epochs, random_seed=random_seed)
        self.cell_type = cell_type
        self.hidden_size = hidden_size
        self.name = f"PyTorch_{cell_type.upper()}"

    def _build_net(self, input_dim: int) -> nn.Module:
        return _GRUNet(
            input_dim=input_dim,
            hidden_size=self.hidden_size,
            num_layers=2,
            dropout=0.2,
            cell_type=self.cell_type,
        )


class TemporalTransformerModel(_BaseTorchSequenceModel):
    """PyTorch 2-layer Transformer Encoder temporal experiment."""

    name = "PyTorch_Transformer"

    def __init__(
        self,
        d_model: int = 32,
        nhead: int = 4,
        seq_len: int = 12,
        batch_size: int = 2048,
        max_epochs: int = 4,
        random_seed: int = 42,
    ) -> None:
        super().__init__(
            seq_len=seq_len,
            batch_size=batch_size,
            max_epochs=max_epochs,
            random_seed=random_seed,
        )
        self.d_model = d_model
        self.nhead = nhead

    def _build_net(self, input_dim: int) -> nn.Module:
        return _TransformerNet(
            input_dim=input_dim,
            d_model=self.d_model,
            nhead=self.nhead,
            num_layers=2,
            seq_len=self.seq_len,
            dropout=0.2,
        )


def save_model_bundle(model: BaseBTCModel, path: str | Path, metadata: dict | None = None) -> Path:
    """Persist trained model bundle and metadata via joblib."""
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "metadata": metadata or {}}, out)
    return out


def load_model_bundle(path: str | Path) -> tuple[BaseBTCModel, dict]:
    """Load persisted model bundle and metadata."""
    payload = joblib.load(path)
    return payload["model"], payload.get("metadata", {})
