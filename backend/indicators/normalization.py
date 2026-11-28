"""Normalisation: winsorised rolling historical percentile (0-100).

For each point t only observations up to t are used - no look-ahead bias.
Missing sub-indicators are NEVER filled with zero; weights are renormalised
and coverage is reported explicitly.
"""
from __future__ import annotations

from typing import Dict, Optional, Tuple

import numpy as np
import pandas as pd

from config import LOOKBACK_DAYS, MIN_SAMPLES


def winsorize(s: pd.Series, lower: float = 0.01, upper: float = 0.99) -> pd.Series:
    s = pd.Series(s).astype(float)
    lo, hi = s.quantile(lower), s.quantile(upper)
    if pd.isna(lo) or pd.isna(hi):
        return s
    return s.clip(lower=lo, upper=hi)


def rolling_percentile(
    series: pd.Series, window: int = LOOKBACK_DAYS, min_periods: int = MIN_SAMPLES
) -> pd.Series:
    """Past-only rolling percentile rank, 0-100. NaN until enough history."""
    s = pd.Series(series).astype(float)
    out = pd.Series(np.nan, index=s.index, dtype=float)
    arr = s.to_numpy(dtype=float)
    for i in range(len(arr)):
        start = max(0, i - window + 1)
        hist = arr[start:i + 1]
        hist = hist[~np.isnan(hist)]
        cur = arr[i]
        if len(hist) < min_periods or np.isnan(cur):
            continue
        lo, hi = np.percentile(hist, [1, 99])
        clipped = min(max(cur, lo), hi)
        out.iloc[i] = float((hist <= clipped).mean() * 100.0)
    return out


def fixed_scale(series: pd.Series, lo: float = 0.0, hi: float = 100.0) -> pd.Series:
    """For indicators already on a known bounded scale (e.g. Fear & Greed)."""
    s = pd.Series(series).astype(float)
    return ((s - lo) / (hi - lo) * 100.0).clip(0, 100)


def combine_weighted(
    scores: Dict[str, pd.Series], weights: Dict[str, float], min_coverage: float = 0.0
) -> Tuple[pd.Series, pd.Series]:
    """Combine normalised sub-scores using available weights only.

    Returns (combined_score_series, coverage_series). Coverage = fraction of
    total weight that is actually present at each timestamp.
    """
    if not scores:
        idx = pd.DatetimeIndex([])
        return pd.Series(index=idx, dtype=float), pd.Series(index=idx, dtype=float)
    index = None
    for s in scores.values():
        index = s.index if index is None else index.union(s.index)
    index = pd.DatetimeIndex(sorted(index))
    total_num = pd.Series(0.0, index=index)
    total_den = pd.Series(0.0, index=index)
    available_den = pd.Series(0.0, index=index)
    for key, w in weights.items():
        available_den += w
        if key not in scores:
            continue
        s = scores[key].reindex(index)
        mask = s.notna()
        total_num = total_num.add(s.fillna(0.0) * w * mask, fill_value=0.0)
        total_den = total_den.add(w * mask, fill_value=0.0)
    combined = pd.Series(np.nan, index=index, dtype=float)
    valid = total_den > 0
    combined[valid] = total_num[valid] / total_den[valid]
    coverage = (total_den / available_den.replace(0, np.nan)).clip(0, 1)
    if min_coverage > 0:
        combined[coverage < min_coverage] = np.nan
    return combined, coverage


def zscore_last(series: pd.Series, window: int = 90) -> Optional[float]:
    """Past-only z-score of the latest value against its rolling window."""
    s = pd.Series(series).dropna()
    if len(s) < 20:
        return None
    tail = s.iloc[-window:]
    mu, sigma = tail.mean(), tail.std(ddof=0)
    if sigma == 0 or pd.isna(sigma):
        return None
    return float((s.iloc[-1] - mu) / sigma)


def last(series: pd.Series) -> Optional[float]:
    s = pd.Series(series).dropna()
    return float(s.iloc[-1]) if len(s) else None
