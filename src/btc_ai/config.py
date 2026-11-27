"""Configuration loader, path resolution, and reproducibility helpers."""

from __future__ import annotations

import os
import random
from pathlib import Path
from typing import Any

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

import numpy as np
import yaml

TIMEFRAME_MINUTES: dict[str, int] = {
    "1m": 1,
    "3m": 3,
    "5m": 5,
    "15m": 15,
    "30m": 30,
    "1h": 60,
    "2h": 120,
    "4h": 240,
    "1d": 1440,
}

PANDAS_FREQ_MAP: dict[str, str] = {
    "1m": "1min",
    "3m": "3min",
    "5m": "5min",
    "15m": "15min",
    "30m": "30min",
    "1h": "1h",
    "2h": "2h",
    "4h": "4h",
    "1d": "1D",
}

BARS_PER_YEAR: dict[str, float] = {
    tf: (365.25 * 24.0 * 60.0) / mins for tf, mins in TIMEFRAME_MINUTES.items()
}


def get_project_root(start: str | Path | None = None) -> Path:
    """Locate the repository root containing configs/config.yaml or src/btc_ai."""
    cur = Path(start).resolve() if start is not None else Path.cwd().resolve()
    if cur.is_file():
        cur = cur.parent
    for candidate in [cur, *cur.parents]:
        if (candidate / "configs" / "config.yaml").exists() or (
            candidate / "src" / "btc_ai"
        ).exists():
            return candidate
    return Path(__file__).resolve().parents[2]


def resolve_path(path_value: str | Path, root: Path | None = None) -> Path:
    """Resolve a path relative to project root unless already absolute."""
    p = Path(path_value)
    if p.is_absolute():
        return p
    base = root if root is not None else get_project_root()
    return (base / p).resolve()


def load_config(config_path: str | Path = "configs/config.yaml") -> dict[str, Any]:
    """Load YAML configuration with automatic project-root fallback."""
    p = Path(config_path)
    if not p.exists():
        p = get_project_root() / config_path
    with open(p, "r", encoding="utf-8") as f:
        cfg: dict[str, Any] = yaml.safe_load(f)
    return cfg


def seed_everything(seed: int = 42) -> None:
    """Set deterministic seeds across Python, NumPy, and PyTorch."""
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    np.random.seed(seed)
    try:
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)
    except ImportError:
        pass
