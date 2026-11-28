"""Spot flow factor (weight 20%).

S1 BTC taker-buy proxy 35% | S2 ETH taker-buy proxy 20% |
S3 BTC+ETH spot volume change 20% | S4 market volume proxy 25%.
Binance single-exchange taker volume is a PROXY, not full-market CVD.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from .normalization import rolling_percentile, combine_weighted


def _taker_proxy(df: pd.DataFrame) -> pd.Series:
    if df is None or df.empty or "taker_buy_volume" not in df.columns:
        return pd.Series(dtype=float)
    vol = df["volume"].replace(0, np.nan)
    return 2.0 * (df["taker_buy_volume"] / vol) - 1.0


def compute_raw(data: dict) -> dict[str, pd.Series]:
    raw: dict[str, pd.Series] = {}
    btc, eth = data.get("BTCUSDT"), data.get("ETHUSDT")
    if btc is not None and not btc.empty:
        raw["S1"] = _taker_proxy(btc).resample("D").mean()
    if eth is not None and not eth.empty:
        raw["S2"] = _taker_proxy(eth).resample("D").mean()
    if btc is not None and eth is not None:
        bv = btc["quote_volume"].resample("D").sum()
        ev = eth["quote_volume"].resample("D").sum()
        total = (bv + ev).reindex(bv.index.union(ev.index)).ffill()
        raw["S3"] = total / total.rolling(30, min_periods=20).mean() - 1
    # S4: aggregate TOP-N market volume change from CoinPaprika historical quotes.
    volumes = data.get("ASSET_VOLUMES")
    if isinstance(volumes, pd.DataFrame) and not volumes.empty:
        agg = volumes.sum(axis=1).sort_index()
        raw["S4"] = agg / agg.rolling(30, min_periods=20).mean() - 1
    return raw


def compute(data: dict) -> dict:
    raw = compute_raw(data)
    scores = {k: rolling_percentile(v) for k, v in raw.items()}
    combined, coverage = combine_weighted(scores, SUB_WEIGHTS["spot_flow"])
    return {
        "raw": {k: v.dropna() for k, v in raw.items()},
        "scores": scores,
        "series": combined,
        "coverage": coverage,
        "weights": SUB_WEIGHTS["spot_flow"],
        "sources": ["Binance", "CoinPaprika"],
        "proxy_notes": {
            "S1": "Binance spot taker-buy volume ratio - single-exchange proxy, not full-market CVD.",
            "S2": "Binance spot taker-buy volume ratio - single-exchange proxy.",
            "S3": "BTC+ETH Binance spot quote volume vs 30d average.",
            "S4": "Aggregated TOP-N CoinPaprika volume_24h vs 30d average (market demand proxy).",
        },
    }
