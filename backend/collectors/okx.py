"""OKX public v5 adapter - auxiliary cross-verification only."""
from __future__ import annotations

from typing import Any, Dict, Optional

import pandas as pd

from config import SOURCE_OKX
from .base import BaseCollector

BASE = "https://www.okx.com"


class OKXCollector(BaseCollector):
    def __init__(self) -> None:
        super().__init__(SOURCE_OKX)
        self.status["notes"] = "Auxiliary cross-check source; not mixed into primary indicators."

    def get_candles(self, inst_id: str = "BTC-USDT", bar: str = "1D", limit: int = 100) -> pd.DataFrame:
        data = self.get(f"{BASE}/api/v5/market/candles", {
            "instId": inst_id, "bar": bar, "limit": limit,
        })
        if not data or not isinstance(data, dict):
            return pd.DataFrame()
        rows = data.get("data") or []
        if not rows:
            return pd.DataFrame()
        df = pd.DataFrame(rows, columns=["timestamp", "open", "high", "low", "close", "volume",
                                         "volCcy", "volCcyQuote", "confirm"][:len(rows[0])])
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="ms", utc=True)
        for c in ["open", "high", "low", "close", "volume"]:
            if c in df.columns:
                df[c] = pd.to_numeric(df[c], errors="coerce")
        return df.set_index("timestamp").sort_index()

    def get_ticker(self, inst_id: str = "BTC-USDT") -> Optional[Dict[str, Any]]:
        data = self.get(f"{BASE}/api/v5/market/ticker", {"instId": inst_id})
        if not data:
            return None
        rows = data.get("data") or []
        return rows[0] if rows else None

    def get_funding_rate(self, inst_id: str = "BTC-USDT-SWAP") -> Optional[Dict[str, Any]]:
        data = self.get(f"{BASE}/api/v5/public/funding-rate", {"instId": inst_id})
        if not data:
            return None
        rows = data.get("data") or []
        return rows[0] if rows else None

    def get_quote_24h(self, inst_id: str = "BTC-USDT") -> Dict[str, Any] | None:
        """Return a normalised 24h quote. Used as fallback when Binance is
        geo-blocked (HTTP 451) in some GitHub Actions regions."""
        ticker = self.get_ticker(inst_id)
        if not ticker:
            return None
        try:
            last = float(ticker.get("last") or 0)
            open24 = float(ticker.get("open24h") or 0)
            return {
                "price": last,
                "change_24h_pct": round((last / open24 - 1) * 100, 3) if open24 else None,
                "high_24h": float(ticker.get("high24h") or 0),
                "low_24h": float(ticker.get("low24h") or 0),
                "volume_24h_quote": float(ticker.get("volCcy24h") or 0),
                "source": SOURCE_OKX,
            }
        except (ValueError, TypeError, ZeroDivisionError):
            return None

    def verify_btc(self) -> Dict[str, Any]:
        ticker = self.get_ticker("BTC-USDT")
        funding = self.get_funding_rate("BTC-USDT-SWAP")
        return {
            "source": SOURCE_OKX,
            "last_price": float(ticker["last"]) if ticker and ticker.get("last") else None,
            "funding_rate": float(funding["fundingRate"]) if funding and funding.get("fundingRate") else None,
            "kline_bars": len(self.get_candles("BTC-USDT", "1D", 30)),
            "available": ticker is not None,
        }
