"""Gate.io public USDT-perpetual adapter — fallback for Binance futures data.

Binance's futures endpoints (fapi.binance.com) are blocked in some CI regions.
Gate.io exposes public funding-rate history, contract stats (open interest) and
candlesticks without an API key. Data fetched here is ALWAYS labelled Gate.io
and is never silently mixed into Binance-labelled series.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import pandas as pd

from config import SOURCE_GATE
from .base import BaseCollector

BASE = "https://api.gateio.ws/api/v4"


class GateCollector(BaseCollector):
    def __init__(self) -> None:
        super().__init__(SOURCE_GATE, timeout=25, retries=3)
        self.status["notes"] = (
            "Public USDT-perpetual fallback for funding / OI / futures volume when "
            "Binance futures is geo-blocked. Source is labelled separately."
        )

    def get_funding(self, contract: str = "BTC_USDT", limit: int = 1000, pages: int = 8) -> pd.DataFrame:
        """Funding history. The endpoint returns ~30 days per call, so page
        backwards with `to` until we have enough samples for a 60-day window."""
        rows: List[Dict[str, Any]] = []
        cursor: Optional[int] = None
        for _ in range(max(1, pages)):
            params: Dict[str, Any] = {"contract": contract, "limit": limit}
            if cursor is not None:
                params["to"] = cursor
            data = self.get(f"{BASE}/futures/usdt/funding_rate", params)
            if not isinstance(data, list) or not data:
                break
            rows.extend(data)
            oldest = min(int(x["t"]) for x in data)
            if cursor is not None and oldest >= cursor:
                break
            cursor = oldest - 1
        if not rows:
            return pd.DataFrame(columns=["timestamp", "funding_rate", "mark_price"])
        df = pd.DataFrame(rows)
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["t"]), unit="s", utc=True)
        df["funding_rate"] = pd.to_numeric(df["r"], errors="coerce")
        df["mark_price"] = None
        return df.set_index("timestamp")[["funding_rate", "mark_price"]].sort_index().loc[lambda d: ~d.index.duplicated(keep="last")]

    def get_open_interest_hist(self, contract: str = "BTC_USDT", interval: str = "1d", limit: int = 1000) -> pd.DataFrame:
        """Daily open-interest value. 1d interval reaches ~2.7 years back, which
        the 3-year rolling percentile needs (1h would cap out at ~6 weeks)."""
        data = self.get(f"{BASE}/futures/usdt/contract_stats", {
            "contract": contract, "interval": interval, "limit": limit,
        })
        if not isinstance(data, list) or not data:
            return pd.DataFrame(columns=["timestamp", "oi", "oi_value"])
        df = pd.DataFrame(data)
        key = "time" if "time" in df.columns else "t"
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df[key]), unit="s", utc=True)
        df["oi"] = pd.to_numeric(df.get("open_interest"), errors="coerce")
        df["oi_value"] = pd.to_numeric(df.get("open_interest_usd"), errors="coerce")
        df = df.dropna(subset=["oi_value"]).set_index("timestamp")[["oi", "oi_value"]].sort_index()
        return df.resample("D").mean().dropna(how="all")

    def get_futures_klines(self, contract: str = "BTC_USDT", interval: str = "1d", limit: int = 1000) -> pd.DataFrame:
        data = self.get(f"{BASE}/futures/usdt/candlesticks", {
            "contract": contract, "interval": interval, "limit": limit,
        })
        if not isinstance(data, list) or not data:
            return pd.DataFrame()
        df = pd.DataFrame(data)
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["t"]), unit="s", utc=True)
        for src, dst in (("o", "open"), ("h", "high"), ("l", "low"), ("c", "close"), ("v", "volume"), ("sum", "quote_volume")):
            df[dst] = pd.to_numeric(df.get(src), errors="coerce")
        return df.set_index("timestamp")[["open", "high", "low", "close", "volume", "quote_volume"]].sort_index()

    def get_quote_24h(self, pair: str = "BTC_USDT") -> Optional[Dict[str, Any]]:
        data = self.get(f"{BASE}/spot/tickers", {"currency_pair": pair})
        if not isinstance(data, list) or not data:
            return None
        t = data[0]
        try:
            last = float(t.get("last") or 0)
            chg = float(t.get("change_percentage") or 0)
            return {
                "price": last,
                "change_24h_pct": chg,
                "high_24h": float(t.get("high_24h") or 0),
                "low_24h": float(t.get("low_24h") or 0),
                "volume_24h_quote": float(t.get("quote_volume") or 0),
                "source": SOURCE_GATE,
            }
        except (TypeError, ValueError):
            return None

    def verify_btc(self) -> Dict[str, Any]:
        quote = self.get_quote_24h("BTC_USDT")
        klines = self.get_futures_klines("BTC_USDT", "1d", 30)
        return {
            "source": SOURCE_GATE,
            "last_price": quote["price"] if quote else None,
            "change_24h_pct": quote["change_24h_pct"] if quote else None,
            "kline_bars": len(klines),
            "available": quote is not None,
        }
