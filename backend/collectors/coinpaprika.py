"""CoinPaprika free public adapter - global market cap, TOP-N universe, history.

Free tier limits apply. Historical TOP-N uses the CURRENT constituent list
(survivorship bias disclosed in docs/api-sources.md). Stablecoins / wrapped /
leveraged assets are excluded.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import pandas as pd

from config import (
    COINPAPRIKA_RETRIES, COINPAPRIKA_TIMEOUT, SOURCE_COINPAPRIKA, TOP_N,
    is_excluded_symbol,
)
from .base import BaseCollector

BASE = "https://api.coinpaprika.com/v1"


class CoinPaprikaCollector(BaseCollector):
    def __init__(self) -> None:
        # Free tier is slow under load: give the ticker payload a longer budget
        # and one extra attempt before falling back to cached metadata.
        super().__init__(SOURCE_COINPAPRIKA, timeout=COINPAPRIKA_TIMEOUT,
                         retries=COINPAPRIKA_RETRIES)
        self.status["notes"] = (
            "Free public tier; TOP-N history uses current constituents (survivorship bias). "
            "Rate limited by provider."
        )

    def get_global(self) -> Optional[Dict[str, Any]]:
        return self.get(f"{BASE}/global")

    def get_tickers(self, limit: int = 100) -> List[Dict[str, Any]]:
        data = self.get(f"{BASE}/tickers", {"limit": limit})
        return data if isinstance(data, list) else []

    def get_historical(self, coin_id: str, days: int = 80) -> pd.DataFrame:
        """Free public tier supports at most ~90 days of daily history."""
        end = datetime.now(timezone.utc)
        start = end - timedelta(days=days)
        data = self.get(f"{BASE}/tickers/{coin_id}/historical", {
            "start": start.strftime("%Y-%m-%d"),
            "end": end.strftime("%Y-%m-%d"),
            "interval": "1d",
        })
        if not isinstance(data, list) or not data:
            return pd.DataFrame()
        df = pd.DataFrame(data)
        df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
        for c in ["price", "volume_24h", "market_cap"]:
            if c in df.columns:
                df[c] = pd.to_numeric(df[c], errors="coerce")
        return df.set_index("timestamp").sort_index()

    def get_top_universe(self, limit: int = 100) -> List[Dict[str, Any]]:
        tickers = self.get_tickers(limit)
        universe: List[Dict[str, Any]] = []
        for t in tickers:
            sym = (t.get("symbol") or "").upper()
            if is_excluded_symbol(sym):
                continue
            if sym in {"BTC", "ETH"}:
                pass  # keep core assets in breadth universe
            q = (t.get("quotes") or {}).get("USD") or {}
            if not q.get("market_cap") or not q.get("price"):
                continue
            universe.append({
                "id": t.get("id"),
                "symbol": sym,
                "name": t.get("name"),
                "rank": t.get("rank"),
                "price": float(q.get("price")),
                "market_cap": float(q.get("market_cap")),
                "volume_24h": float(q.get("volume_24h") or 0),
                "change_30d": float(q.get("percent_change_30d") or 0),
                "last_updated": t.get("last_updated"),
            })
            if len(universe) >= TOP_N:
                break
        return universe

    def collect_all(self) -> Dict[str, Any]:
        result: Dict[str, Any] = {"global": None, "tickers": [], "universe": [], "history": {}}
        glob = self.get_global()
        if glob:
            result["global"] = {
                "market_cap_usd": float(glob.get("market_cap_usd") or 0),
                "volume_24h_usd": float(glob.get("volume_24h_usd") or 0),
                "btc_dominance": float(glob.get("bitcoin_dominance_percentage") or 0),
                "market_cap_change_24h": float(glob.get("market_cap_change_24h") or 0),
                "last_updated": glob.get("last_updated"),
            }
        universe = self.get_top_universe(100)
        result["universe"] = universe
        result["tickers"] = self.get_tickers(30)
        # Free tier history is capped at ~90 days. We do NOT fabricate longer
        # history; breadth uses Binance 1D K-lines for the TOP-N universe instead.
        # Only BTC market-cap history is collected here for the T4 proxy.
        btc = next((a for a in universe if a["symbol"] == "BTC"), None)
        if btc:
            hist = self.get_historical(btc["id"], 80)
            if not hist.empty:
                result["history"]["BTC"] = hist
        return result
