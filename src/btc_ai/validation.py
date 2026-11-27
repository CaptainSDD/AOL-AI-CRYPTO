"""Chronological splitting and purged walk-forward cross-validation."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterator

import numpy as np
import pandas as pd


def chronological_dev_test_split(
    df: pd.DataFrame,
    test_days: int = 90,
    purge_bars: int = 4,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split DataFrame chronologically into purged Development and Final Untouched Test sets."""
    work = df.sort_values("timestamp").reset_index(drop=True)
    ts = pd.to_datetime(work["timestamp"], utc=True)
    test_start = ts.max() - pd.Timedelta(days=test_days)

    test_df = work[ts >= test_start].copy().reset_index(drop=True)
    dev_mask = ts < test_start
    if "label_end_timestamp" in work.columns:
        label_end = pd.to_datetime(work["label_end_timestamp"], utc=True)
        dev_mask = dev_mask & (label_end < test_start)

    dev_df = work[dev_mask].copy().reset_index(drop=True)
    if purge_bars > 0 and "label_end_timestamp" not in work.columns and len(dev_df) > purge_bars:
        dev_df = dev_df.iloc[:-purge_bars].copy().reset_index(drop=True)

    if dev_df.empty or test_df.empty:
        raise ValueError(
            f"Invalid split: dev rows={len(dev_df)}, test rows={len(test_df)} for test_days={test_days}"
        )
    return dev_df, test_df


@dataclass
class WalkForwardFold:
    fold: int
    train_idx: np.ndarray
    val_idx: np.ndarray
    n_purged: int
    train_start: pd.Timestamp | None = None
    train_end: pd.Timestamp | None = None
    val_start: pd.Timestamp | None = None
    val_end: pd.Timestamp | None = None


class PurgedWalkForwardSplit:
    """Chronological expanding or rolling walk-forward splitter with label purging."""

    def __init__(
        self,
        n_splits: int = 5,
        horizon_bars: int = 4,
        embargo_bars: int = 0,
        mode: str = "expanding",
        min_train_frac: float = 0.40,
        max_train_bars: int | None = None,
    ) -> None:
        if n_splits < 2:
            raise ValueError("n_splits must be >= 2")
        if mode not in {"expanding", "rolling"}:
            raise ValueError("mode must be 'expanding' or 'rolling'")
        self.n_splits = n_splits
        self.horizon_bars = int(horizon_bars)
        self.embargo_bars = int(embargo_bars)
        self.mode = mode
        self.min_train_frac = float(min_train_frac)
        self.max_train_bars = max_train_bars

    def split(self, df: pd.DataFrame) -> Iterator[WalkForwardFold]:
        n = len(df)
        first_val_start = int(np.floor(n * self.min_train_frac))
        val_blocks = np.array_split(np.arange(first_val_start, n), self.n_splits)

        has_ts = "timestamp" in df.columns
        has_label_end = "label_end_timestamp" in df.columns
        ts = pd.to_datetime(df["timestamp"], utc=True) if has_ts else None
        label_end = (
            pd.to_datetime(df["label_end_timestamp"], utc=True) if has_label_end else None
        )

        for fold_id, val_idx in enumerate(val_blocks):
            if len(val_idx) == 0:
                continue
            val_start_i = int(val_idx[0])
            gap = self.horizon_bars + self.embargo_bars
            raw_train_end = max(0, val_start_i - gap)

            if self.mode == "rolling" and self.max_train_bars is not None:
                train_start_i = max(0, raw_train_end - self.max_train_bars)
            else:
                train_start_i = 0

            train_idx = np.arange(train_start_i, raw_train_end, dtype="int64")

            # Also enforce timestamp-level purging when label_end_timestamp is present
            if has_ts and has_label_end and len(train_idx) > 0:
                val_start_ts = ts.iloc[val_start_i]
                non_overlap = (label_end.iloc[train_idx] < val_start_ts).to_numpy()
                train_idx = train_idx[non_overlap]

            n_purged = val_start_i - (int(train_idx[-1]) + 1) if len(train_idx) > 0 else val_start_i
            if len(train_idx) < 50:
                continue

            yield WalkForwardFold(
                fold=fold_id + 1,
                train_idx=train_idx,
                val_idx=val_idx.astype("int64"),
                n_purged=int(n_purged),
                train_start=ts.iloc[train_idx[0]] if has_ts else None,
                train_end=ts.iloc[train_idx[-1]] if has_ts else None,
                val_start=ts.iloc[val_idx[0]] if has_ts else None,
                val_end=ts.iloc[val_idx[-1]] if has_ts else None,
            )


def assert_no_overlap(
    train_idx: np.ndarray,
    val_idx: np.ndarray,
    horizon_bars: int,
) -> None:
    """Assert strict chronological separation with full label-horizon purging."""
    if len(train_idx) == 0 or len(val_idx) == 0:
        raise ValueError("Empty fold indices")
    max_train = int(np.max(train_idx))
    min_val = int(np.min(val_idx))
    if max_train + horizon_bars >= min_val:
        raise AssertionError(
            f"Leakage detected: max(train_idx)={max_train} + horizon={horizon_bars} >= min(val_idx)={min_val}"
        )
