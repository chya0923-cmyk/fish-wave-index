"""Fish Wave Risk Index (FRI).

FRI = 0.40L + 0.25R + 0.20D + 0.15Q
L leverage crowding | R volatility anomaly | D drawdown pressure | Q liquidity stress proxy.
"""
from __future__ import annotations

from typing import Any, Dict

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from indicators.normalization import rolling_percentile, combine_weighted, last

FRI_WEIGHTS = {"L": 0.40, "R": 0.25, "D": 0.20, "Q": 0.15}


def compute_fri(data: Dict[str, Any], factors: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    lev = factors.get("leverage", {}).get("series", pd.Series(dtype=float))
    btc = data.get("BTCUSDT")
    scores: Dict[str, pd.Series] = {}
    if not lev.empty:
        scores["L"] = lev

    if btc is not None and not btc.empty:
        c = btc["close"]
        ret = c.pct_change()
        vol30 = ret.rolling(30, min_periods=20).std() * np.sqrt(365)
        scores["R"] = rolling_percentile(vol30, window=365, min_periods=60)
        dd = c / c.rolling(90, min_periods=60).max() - 1.0
        scores["D"] = rolling_percentile(-dd, window=365, min_periods=60)
        # Q: liquidity stress proxy - falling spot volume = stress.
        sv = btc["quote_volume"].resample("D").sum()
        vol_change = sv / sv.rolling(30, min_periods=20).mean() - 1
        scores["Q"] = rolling_percentile(-vol_change, window=365, min_periods=60)

    series, coverage = combine_weighted(scores, FRI_WEIGHTS)
    val = last(series)
    cov = last(coverage) or 0.0
    status = "OK" if val is not None and cov >= 0.7 else "DATA INSUFFICIENT"
    return {
        "series": series,
        "coverage": coverage,
        "latest": round(val, 2) if val is not None else None,
        "status": status,
        "weights": FRI_WEIGHTS,
        "notes": {
            "L": "Leverage factor (OI + funding + futures/spot volume).",
            "R": "30d annualised realised volatility vs trailing 1y percentile.",
            "D": "Drawdown from 90d high, expressed as trailing 1y percentile.",
            "Q": "PROXY: falling BTC spot volume vs 30d average. Not order-book depth.",
        },
    }
