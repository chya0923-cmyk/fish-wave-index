"""Alternative.me Crypto Fear & Greed Index public adapter."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import pandas as pd

from config import SOURCE_FNG
from .base import BaseCollector

BASE = "https://api.alternative.me/fng/"


class FearGreedCollector(BaseCollector):
    def __init__(self) -> None:
        super().__init__(SOURCE_FNG)
        self.status["notes"] = "Daily sentiment index; historical endpoint free but rate-limited."

    def get_history(self, limit: int = 1200) -> pd.DataFrame:
        data = self.get(BASE, {"limit": limit, "format": "json"})
        if not data or not isinstance(data, dict):
            return pd.DataFrame()
        rows: List[Dict[str, Any]] = data.get("data") or []
        if not rows:
            return pd.DataFrame()
        df = pd.DataFrame(rows)
        df["timestamp"] = pd.to_datetime(pd.to_numeric(df["timestamp"]), unit="s", utc=True).dt.normalize()
        df["value"] = pd.to_numeric(df["value"], errors="coerce")
        df["classification"] = df.get("value_classification")
        return df.set_index("timestamp")[["value", "classification"]].sort_index()
