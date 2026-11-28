"""FWI composite engine.

FWI = 0.25T + 0.20B + 0.20S + 0.15L + 0.20V
Frontend never recomputes this value.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from config import FACTOR_WEIGHTS, MIN_COVERAGE, MODEL_VERSION
from indicators.normalization import combine_weighted, last


def compute_fwi(factors: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    scores = {name: f["series"] for name, f in factors.items() if f.get("series") is not None}
    series, coverage = combine_weighted(scores, FACTOR_WEIGHTS)
    latest = last(series)
    latest_cov = last(coverage)

    valid_factors = [n for n, f in factors.items() if last(f.get("series", pd.Series(dtype=float))) is not None]
    core_valid = factors.get("trend", {}).get("series") is not None and last(
        factors.get("trend", {}).get("series", pd.Series(dtype=float))
    ) is not None

    publishable = (
        len(valid_factors) >= 4
        and (latest_cov or 0) >= 0.80
        and core_valid
        and latest is not None
    )
    status = "DATA INSUFFICIENT"
    if publishable:
        status = "WARMING UP" if any(
            last(f.get("coverage", pd.Series(dtype=float))) is not None
            and last(f["coverage"]) < MIN_COVERAGE for f in factors.values()
        ) else "OK"

    contributions: Dict[str, Optional[float]] = {}
    for name, f in factors.items():
        v = last(f.get("series", pd.Series(dtype=float)))
        contributions[name] = round(v * FACTOR_WEIGHTS[name], 3) if v is not None and publishable else None

    return {
        "series": series,
        "coverage": coverage,
        "latest": round(latest, 2) if latest is not None and publishable else None,
        "status": status,
        "valid_factors": valid_factors,
        "factor_count": len(valid_factors),
        "coverage_ratio": round(latest_cov, 4) if latest_cov is not None else None,
        "contributions": contributions,
        "weights": FACTOR_WEIGHTS,
        "model_version": MODEL_VERSION,
        "publishable": publishable,
    }
