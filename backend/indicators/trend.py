"""Trend structure factor (weight 25%).

T1 BTC MA structure 35% | T2 BTC slope 25% | T3 ETH structure 15% | T4 total market trend 25%
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from .normalization import rolling_percentile, combine_weighted


def _ma_structure(close: pd.Series) -> pd.Series:
    e20 = close.ewm(span=20, adjust=False).mean()
    e50 = close.ewm(span=50, adjust=False).mean()
    s200 = close.rolling(200, min_periods=150).mean()
    r1 = close / e20 - 1
    r2 = e20 / e50 - 1
    r3 = e50 / s200 - 1
    return 0.40 * r1 + 0.35 * r2 + 0.25 * r3


def compute_raw(data: dict) -> dict[str, pd.Series]:
    btc = data.get("BTCUSDT")
    eth = data.get("ETHUSDT")
    raw: dict[str, pd.Series] = {}
    if btc is None or btc.empty:
        return raw
    c = btc["close"]
    raw["T1"] = _ma_structure(c)
    ret20 = c.pct_change(20)
    ret50 = c.pct_change(50)
    raw["T2"] = 0.5 * ret20 + 0.5 * ret50
    if eth is not None and not eth.empty:
        raw["T3"] = _ma_structure(eth["close"])
    # T4: market capitalisation trend proxy (BTC market cap from CoinPaprika history)
    mcap = data.get("MARKET_CAP")
    if mcap is not None and not mcap.empty:
        mc = mcap.reindex(c.index).ffill()
        ma50 = mc.rolling(50, min_periods=40).mean()
        ma200 = mc.rolling(200, min_periods=150).mean()
        raw["T4"] = 0.5 * mc.pct_change(30) + 0.5 * (ma50 / ma200 - 1)
    else:
        # Fallback proxy: equal-weight TOP-N proxy return vs BTC is not available;
        # use BTC 90d trend as clearly-labelled proxy.
        raw["T4"] = 0.6 * c.pct_change(30) + 0.4 * c.pct_change(90)
    return raw


def compute(data: dict) -> dict:
    raw = compute_raw(data)
    scores = {k: rolling_percentile(v) for k, v in raw.items()}
    combined, coverage = combine_weighted(scores, SUB_WEIGHTS["trend"])
    return {
        "raw": {k: v.dropna() for k, v in raw.items()},
        "scores": scores,
        "series": combined,
        "coverage": coverage,
        "weights": SUB_WEIGHTS["trend"],
        "sources": ["Binance", "CoinPaprika"],
        "proxy_notes": {"T4": "Uses BTC market-cap history as total-market trend proxy when global history unavailable."},
    }
