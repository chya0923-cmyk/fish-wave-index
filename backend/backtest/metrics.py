"""Backtest performance metrics - no future leakage in signal generation."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np


def _clean(values: List[Optional[float]]) -> np.ndarray:
    return np.array([v for v in values if v is not None and not np.isnan(v)], dtype=float)


def max_drawdown(returns: List[Optional[float]]) -> Optional[float]:
    r = _clean(returns)
    if len(r) < 2:
        return None
    equity = np.cumprod(1.0 + r)
    peak = np.maximum.accumulate(equity)
    dd = equity / peak - 1.0
    return float(dd.min() * 100)


def performance(returns: List[Optional[float]], overlapping: bool = True) -> Dict[str, Any]:
    """Descriptive stats for horizon returns.

    When windows overlap (the default), compounding them into an equity curve
    is meaningless - the same price move appears in many windows. In that case
    max_drawdown_pct is reported as None and the worst single window is shown
    instead. This avoids fake ~-100% drawdowns from overlapping-window paths.
    """
    r = _clean(returns)
    if len(r) == 0:
        return {"count": 0, "note": "insufficient data"}
    mean = float(r.mean())
    std = float(r.std(ddof=1)) if len(r) > 1 else 0.0
    result = {
        "count": len(r),
        "mean_return_pct": round(mean * 100, 4),
        "median_return_pct": round(float(np.median(r)) * 100, 4),
        "win_rate_pct": round(float((r > 0).mean() * 100), 2),
        "std_pct": round(std * 100, 4),
        "sharpe_per_window": round(mean / std, 4) if std > 0 else None,
        "worst_window_return_pct": round(float(r.min()) * 100, 4),
        "max_drawdown_pct": None if overlapping else round(max_drawdown(list(r)) or 0, 4),
        "note": (
            "Overlapping windows: stats are descriptive, NOT annualised. "
            "max_drawdown is N/A (overlap); worst_window shown instead."
            if overlapping else
            "Non-overlapping window stats; descriptive only."
        ),
    }
    return result


def mfe_mae(prices: List[float], entry: int, hold: int) -> Dict[str, Optional[float]]:
    if entry < 0 or entry + hold >= len(prices):
        return {"mfe_pct": None, "mae_pct": None}
    p0 = prices[entry]
    # Guard against missing/zero prices from incomplete history rows.
    if not p0 or p0 <= 0:
        return {"mfe_pct": None, "mae_pct": None}
    window = [p for p in prices[entry + 1: entry + hold + 1] if p and p > 0]
    if not window:
        return {"mfe_pct": None, "mae_pct": None}
    return {
        "mfe_pct": round((max(window) / p0 - 1) * 100, 2),
        "mae_pct": round((min(window) / p0 - 1) * 100, 2),
    }
