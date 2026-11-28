"""Cycle Momentum (CM).

CM = 0.60 * Z(28d FWI change) + 0.40 * Z(28d trend change), mapped to -100..+100.
Z-scores use past-only rolling 90-day windows.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from indicators.normalization import last


def _rolling_z(s: pd.Series, window: int = 90, min_periods: int = 30) -> pd.Series:
    mu = s.rolling(window, min_periods=min_periods).mean()
    sigma = s.rolling(window, min_periods=min_periods).std(ddof=0)
    return (s - mu) / sigma.replace(0, np.nan)


def compute_cm(fwi: Dict[str, Any], trend: Dict[str, Any]) -> Dict[str, Any]:
    f = fwi.get("series", pd.Series(dtype=float))
    t = trend.get("series", pd.Series(dtype=float))
    if f.empty or t.empty:
        return {"series": pd.Series(dtype=float), "latest": None, "status": "DATA INSUFFICIENT"}

    idx = f.index.union(t.index)
    f = f.reindex(idx).ffill()
    t = t.reindex(idx).ffill()
    dfwi = f - f.shift(28)
    dtrend = t - t.shift(28)
    z_f = _rolling_z(dfwi)
    z_t = _rolling_z(dtrend)
    raw = 0.60 * z_f + 0.40 * z_t
    series = np.tanh(raw) * 100.0
    series = pd.Series(series, index=idx).dropna()
    val = last(series)
    if val is None or not fwi.get("publishable"):
        status = "DATA INSUFFICIENT"
    elif len(series) < 90:
        status = "WARMING UP"
    else:
        status = "OK"
    return {"series": series, "latest": round(val, 2) if val is not None else None, "status": status}
