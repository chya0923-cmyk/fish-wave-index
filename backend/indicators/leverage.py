"""Leverage risk factor (weight 15%).

L1 OI historical level 30% | L2 OI-weighted funding 30% |
L3 futures/spot volume ratio 20% | L4 funding extremity 20%.

Important: rising OI is NOT inherently bearish. Higher score = higher leverage
crowding / risk temperature, not a directional price signal.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from config import SUB_WEIGHTS
from .normalization import rolling_percentile, combine_weighted


def compute_raw(data: dict) -> dict[str, pd.Series]:
    raw: dict[str, pd.Series] = {}
    oi = data.get("OI")
    funding = data.get("FUNDING")
    btc = data.get("BTCUSDT")
    eth = data.get("ETHUSDT")
    fvol = data.get("FUTURES_VOLUME")

    if oi is not None and not oi.empty and "oi_value" in oi.columns:
        raw["L1"] = oi["oi_value"].resample("D").mean().dropna()
    if oi is not None and funding is not None and not oi.empty and not funding.empty:
        oi_d = oi["oi_value"].resample("D").mean()
        fr_d = funding["funding_rate"].resample("D").mean()
        aligned = pd.concat([oi_d.rename("oi"), fr_d.rename("fr")], axis=1).ffill()
        # L2 = OI-weighted 7d mean funding rate = Σ(fr·OI) / Σ(OI).
        # Dividing by the notional is what keeps the rate in a human scale;
        # the old implementation returned Σ(fr·OI) (hundreds of thousands).
        num = (aligned["fr"] * aligned["oi"]).rolling(7, min_periods=3).sum()
        den = aligned["oi"].rolling(7, min_periods=3).sum()
        raw["L2"] = (num / den.replace(0, np.nan)) * 100.0  # % per funding interval
        # L4 = 14d mean |funding|, also expressed in % so it is not rounded to 0.0.
        raw["L4"] = aligned["fr"].abs().rolling(14, min_periods=5).mean() * 100.0
    if fvol is not None and not fvol.empty and "volume" in fvol.columns and btc is not None and eth is not None:
        # FUTURES_VOLUME is a DataFrame with a single 'volume' column.
        fv = fvol["volume"].astype(float).reindex(btc.index.union(eth.index)).ffill()
        sv = (btc["quote_volume"] + eth["quote_volume"]).reindex(fv.index).ffill()
        raw["L3"] = fv / sv.replace(0, np.nan)
    return raw


def compute(data: dict) -> dict:
    raw = compute_raw(data)
    scores = {k: rolling_percentile(v) for k, v in raw.items()}
    combined, coverage = combine_weighted(scores, SUB_WEIGHTS["leverage"])
    return {
        "raw": {k: v.dropna() for k, v in raw.items()},
        "scores": scores,
        "series": combined,
        "coverage": coverage,
        "weights": SUB_WEIGHTS["leverage"],
        "sources": ["Binance", "Gate.io"],
        "proxy_notes": {
            "L1": "BTC+ETH aggregate open interest value (Binance USDT-M; Gate.io USDT perpetual fallback when Binance futures is geo-blocked).",
            "L2": "OI-weighted 7d mean funding rate (% per interval) = Σ(fr·OI)/Σ(OI) over the window.",
            "L3": "Futures/spot quote-volume ratio (BTC+ETH), futures leg may be Gate.io fallback.",
            "L4": "14d mean absolute funding rate (% per interval) - crowding from both long and short side.",
        },
    }
