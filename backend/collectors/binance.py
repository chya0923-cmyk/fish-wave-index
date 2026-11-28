"""Binance public market data adapter (spot + USDT-margined futures).

No API key. All endpoints are public REST. Failures are isolated to this adapter.
"""
from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import pandas as pd

from config import DATA_DIR, SOURCE_BINANCE
from .base import BaseCollector

SPOT = "https://api.binance.com"
FUTURES = "https://fapi.binance.com"


def _ms(dt: datetime) -> int:
    return int(dt.timestamp() * 1000)


class BinanceCollector(BaseCollector):
    def __init__(self) -> None:
        super().__init__(SOURCE_BINANCE)
        self.spot = SPOT
        self.futures = FUTURES

    def _paginate(
        self, url: str, params: Dict[str, Any], time_key: Any,
        start: datetime, end: datetime, max_limit: int = 1000,
    ) -> List[Any]:
        rows: List[Any] = []
        cursor = _ms(start)
        end_ms = _ms(end)
        guard = 0
        while cursor < end_ms and guard < 60:
            guard += 1
            p = dict(params)
            p["limit"] = max_limit
            p["startTime"] = cursor
            p["endTime"] = end_ms
            batch = self.get(url, p)
            if not batch or not isinstance(batch, list):
                break
            rows.extend(batch)
            if len(batch) < max_limit:
                break
            last = batch[-1][time_key] if isinstance(batch[-1], dict) else batch[-1][0]
            nxt = int(last) + 1
            if nxt <= cursor:
                break
            cursor = nxt
        # deduplicate by timestamp while preserving order
        seen: set[int] = set()
        unique: List[Any] = []
        for row in rows:
            ts = int(row[time_key] if isinstance(row, dict) else row[0])
            if ts in seen:
                continue
            seen.add(ts)
            unique.append(row)
        return sorted(unique, key=lambda r: int(r[time_key] if isinstance(r, dict) else r[0]))

    def get_klines(self, symbol: str, interval: str, years: float = 3.0) -> pd.DataFrame:
        end = datetime.now(timezone.utc)
        start = end - timedelta(days=int(365 * years))
        raw = self._paginate(
            f"{self.spot}/api/v3/klines",
            {"symbol": symbol, "interval": interval},
            0, start, end, 1000,
        )
        cols = ["timestamp", "open", "high", "low", "close", "volume", "close_time",
                "quote_volume", "trades", "taker_buy_volume", "taker_buy_quote_volume", "ignore"]
        df = pd.DataFrame(raw, columns=cols)
        if df.empty:
            return df
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="ms", utc=True)
        numeric = ["open", "high", "low", "close", "volume", "quote_volume",
                   "taker_buy_volume", "taker_buy_quote_volume", "trades"]
        for c in numeric:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        df = df.set_index("timestamp").sort_index()
        return df[["open", "high", "low", "close", "volume", "quote_volume",
                   "taker_buy_volume", "taker_buy_quote_volume", "trades"]]

    def get_funding_rate(self, symbol: str, years: float = 3.0) -> pd.DataFrame:
        end = datetime.now(timezone.utc)
        start = end - timedelta(days=int(365 * years))
        raw = self._paginate(
            f"{self.futures}/fapi/v1/fundingRate",
            {"symbol": symbol}, "fundingTime", start, end, 1000,
        )
        df = pd.DataFrame(raw)
        if df.empty:
            return pd.DataFrame(columns=["timestamp", "funding_rate", "mark_price"])
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["fundingTime"]), unit="ms", utc=True)
        df["funding_rate"] = pd.to_numeric(df["fundingRate"], errors="coerce")
        df["mark_price"] = pd.to_numeric(df.get("markPrice"), errors="coerce")
        return df.set_index("timestamp")[["funding_rate", "mark_price"]].sort_index()

    def get_open_interest_hist(self, symbol: str, period: str = "1h", days: int = 30) -> pd.DataFrame:
        """Binance free OI history is limited to recent data (~30 days).

        We request 1h bars (up to ~720 points) and aggregate to daily. The short
        coverage is disclosed in data_status.json; L1 percentile uses the
        available sample rather than fabricating 3 years of OI history.
        """
        end = datetime.now(timezone.utc)
        start = end - timedelta(days=days)
        raw = self._paginate(
            f"{self.futures}/futures/data/openInterestHist",
            {"symbol": symbol, "period": period}, "timestamp", start, end, 500,
        )
        df = pd.DataFrame(raw)
        if df.empty:
            return pd.DataFrame(columns=["timestamp", "oi", "oi_value"])
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="ms", utc=True)
        df["oi"] = pd.to_numeric(df["sumOpenInterest"], errors="coerce")
        df["oi_value"] = pd.to_numeric(df["sumOpenInterestValue"], errors="coerce")
        df = df.set_index("timestamp")[["oi", "oi_value"]].sort_index()
        if period != "1d":
            df = df.resample("D").mean().dropna(how="all")
        return df

    def get_futures_klines(self, symbol: str, interval: str = "1d", years: float = 1.0) -> pd.DataFrame:
        end = datetime.now(timezone.utc)
        start = end - timedelta(days=int(365 * years))
        raw = self._paginate(
            f"{self.futures}/fapi/v1/klines",
            {"symbol": symbol, "interval": interval}, 0, start, end, 1000,
        )
        cols = ["timestamp", "open", "high", "low", "close", "volume", "close_time",
                "quote_volume", "trades", "taker_buy_volume", "taker_buy_quote_volume", "ignore"]
        df = pd.DataFrame(raw, columns=cols)
        if df.empty:
            return df
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="ms", utc=True)
        for c in ["open", "high", "low", "close", "volume", "quote_volume", "taker_buy_volume"]:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        return df.set_index("timestamp")[["open", "high", "low", "close", "volume", "quote_volume"]].sort_index()

    def get_ticker_24h(self, symbol: str) -> Optional[Dict[str, Any]]:
        data = self.get(f"{self.spot}/api/v3/ticker/24hr", {"symbol": symbol})
        return data if isinstance(data, dict) else None

    def collect_all(self, symbols: List[str]) -> Dict[str, pd.DataFrame]:
        frames: Dict[str, pd.DataFrame] = {}
        for sym in symbols:
            for interval in ("1d", "4h"):
                df = self.get_klines(sym, interval, 3 if interval == "1d" else 1)
                if not df.empty:
                    frames[f"spot_{sym}_{interval}"] = df
            fr = self.get_funding_rate(sym, 3)
            if not fr.empty:
                frames[f"funding_{sym}"] = fr
            oi = self.get_open_interest_hist(sym, "1h", 30)
            if not oi.empty:
                frames[f"oi_{sym}"] = oi
            fk = self.get_futures_klines(sym, "1d", 1)
            if not fk.empty:
                frames[f"futures_{sym}_1d"] = fk
        return frames
