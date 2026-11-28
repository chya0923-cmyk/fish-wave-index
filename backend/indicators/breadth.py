"""Market breadth factor (weight 20%).

B1 TOP-N above EMA50 35% | B2 above SMA200 30% | B3 positive 30d 20% |
B4 TOP-N equal-weight relative strength vs BTC 15%.
Universe = current TOP-N constituents; stablecoins/wrapped/leveraged excluded.
Survivorship bias is disclosed in docs/api-sources.md.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from .normalization import rolling_percentile, combine_weighted


def compute_raw(data: dict) -> dict[str, pd.Series]:
    hist = data.get("ASSET_HISTORY") or {}
    raw: dict[str, pd.Series] = {}
    if not hist:
        return raw
    closes = pd.DataFrame({sym: df["close"] for sym, df in hist.items() if df is not None and not df.empty})
    if closes.empty:
        return raw
    closes = closes.reindex(sorted(closes.index))
    count = closes.notna().sum(axis=1).replace(0, np.nan)
    e50 = closes.ewm(span=50, adjust=False).mean()
    s200 = closes.rolling(200, min_periods=150).mean()
    raw["B1"] = (closes > e50).sum(axis=1) / count
    raw["B2"] = (closes > s200).sum(axis=1) / count
    ret30 = closes / closes.shift(30) - 1
    raw["B3"] = (ret30 > 0).sum(axis=1) / count
    ew = ret30.mean(axis=1)
    btc = data.get("BTCUSDT")
    if btc is not None and not btc.empty:
        btc_ret = btc["close"].pct_change(30).reindex(closes.index)
        raw["B4"] = ew - btc_ret
    else:
        raw["B4"] = ew
    return raw


def compute(data: dict) -> dict:
    raw = compute_raw(data)
    scores = {k: rolling_percentile(v) for k, v in raw.items()}
    combined, coverage = combine_weighted(scores, SUB_WEIGHTS["breadth"])
    return {
        "raw": {k: v.dropna() for k, v in raw.items()},
        "scores": scores,
        "series": combined,
        "coverage": coverage,
        "weights": SUB_WEIGHTS["breadth"],
        "sources": ["CoinPaprika"],
        "proxy_notes": {"B4": "TOP-N equal-weight relative return vs BTC (TOTAL3 proxy)."},
    }
