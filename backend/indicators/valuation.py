"""Sentiment & valuation factor (weight 20%).

V1 Fear & Greed 25% | V2 BTC vs 200-week MA deviation 25% |
V3 BTC vs 200-day MA deviation 25% | V4 long-term return / volatility proxy 25%.
No paid on-chain data (MVRV/NUPL) is used. V4 is explicitly labelled a proxy.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from .normalization import rolling_percentile, fixed_scale, combine_weighted


def compute_raw(data: dict) -> dict[str, pd.Series]:
    raw: dict[str, pd.Series] = {}
    fng = data.get("FNG")
    btc = data.get("BTCUSDT")
    if fng is not None and not fng.empty:
        raw["V1"] = fng["value"].astype(float)
    if btc is None or btc.empty:
        return raw
    c = btc["close"]
    ma200d = c.rolling(200, min_periods=150).mean()
    raw["V3"] = c / ma200d - 1
    # 200-week = ~1400 days; needs >= 5 years of history.
    ma200w = c.rolling(1400, min_periods=1000).mean()
    raw["V2"] = c / ma200w - 1
    # V4 proxy: long-term return adjusted by realised volatility.
    ret365 = c / c.shift(365) - 1
    vol60 = c.pct_change().rolling(60, min_periods=40).std() * np.sqrt(365)
    raw["V4"] = 0.6 * ret365 - 0.4 * vol60
    return raw


def compute(data: dict) -> dict:
    raw = compute_raw(data)
    scores: dict[str, pd.Series] = {}
    for key, s in raw.items():
        scores[key] = fixed_scale(s) if key == "V1" else rolling_percentile(s)
    combined, coverage = combine_weighted(scores, SUB_WEIGHTS["valuation"])
    return {
        "raw": {k: v.dropna() for k, v in raw.items()},
        "scores": scores,
        "series": combined,
        "coverage": coverage,
        "weights": SUB_WEIGHTS["valuation"],
        "sources": ["Alternative.me", "Binance"],
        "proxy_notes": {
            "V1": "Crypto Fear & Greed Index (already 0-100).",
            "V2": "BTC vs 200-week SMA deviation; requires ~5y price history.",
            "V3": "BTC vs 200-day SMA deviation.",
            "V4": "PROXY: 365d return minus 60d annualised realised volatility. NOT MVRV/NUPL.",
        },
    }
