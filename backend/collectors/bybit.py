"""Bybit public v5 adapter - auxiliary cross-verification only.

Data from this exchange is NEVER silently merged with Binance data.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import pandas as pd

from config import SOURCE_BYBIT
from .base import BaseCollector

BASE = "https://api.bybit.com"


class BybitCollector(BaseCollector):
    def __init__(self) -> None:
        super().__init__(SOURCE_BYBIT)
        self.status["notes"] = "Auxiliary cross-check source; not mixed into primary indicators."

    def get_kline(self, symbol: str = "BTCUSDT", interval: str = "D", limit: int = 200) -> pd.DataFrame:
        data = self.get(f"{BASE}/v5/market/kline", {
            "category": "spot", "symbol": symbol, "interval": interval, "limit": limit,
        })
        df = pd.DataFrame()
        if not data or not isinstance(data, dict):
            return df
        rows = (data.get("result") or {}).get("list") or []
        if not rows:
            return df
        df = pd.DataFrame(rows, columns=["timestamp", "open", "high", "low", "close", "volume", "turnover"])
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="ms", utc=True)
        for c in ["open", "high", "low", "close", "volume", "turnover"]:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        return df.set_index("timestamp").sort_index()

    def get_ticker(self, symbol: str = "BTCUSDT") -> Optional[Dict[str, Any]]:
        data = self.get(f"{BASE}/v5/market/tickers", {"category": "spot", "symbol": symbol})
        if not data:
            return None
        rows = (data.get("result") or {}).get("list") or []
        return rows[0] if rows else None

    def get_funding_rate(self, symbol: str = "BTCUSDT") -> Optional[Dict[str, Any]]:
        data = self.get(f"{BASE}/v5/market/funding/history", {
            "category": "linear", "symbol": symbol, "limit": 10,
        })
        if not data:
            return None
        rows = (data.get("result") or {}).get("list") or []
        return rows[0] if rows else None

    def verify_btc(self) -> Dict[str, Any]:
        ticker = self.get_ticker("BTCUSDT")
        return {
            "source": SOURCE_BYBIT,
            "last_price": float(ticker["lastPrice"]) if ticker and ticker.get("lastPrice") else None,
            "change_24h_pct": float(ticker["price24hPcnt"]) * 100 if ticker and ticker.get("price24hPcnt") else None,
            "kline_bars": len(self.get_kline("BTCUSDT", "D", 30)),
            "available": ticker is not None,
        }
