"""Shared HTTP client with retry, timeout, rate limiting and status tracking."""
from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import requests

from config import MAX_RETRIES, REQUEST_TIMEOUT, RATE_LIMIT_SLEEP

logger = logging.getLogger("fwi.collectors")


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class BaseCollector:
    def __init__(self, name: str, timeout: int = REQUEST_TIMEOUT, retries: int = MAX_RETRIES):
        self.name = name
        self.timeout = timeout
        self.retries = retries
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": "FishWaveIndex/1.0 (open-source research; github.com/chya0923-cmyk/fish-wave-index)",
            "Accept": "application/json",
        })
        self.status: Dict[str, Any] = {
            "source": name,
            "status": "error",
            "last_success": None,
            "last_error": None,
            "request_count": 0,
            "notes": "",
        }

    @staticmethod
    def _api_error(data: Any) -> Optional[str]:
        if isinstance(data, dict):
            if data.get("code") not in (None, 0, "0"):
                return f"code={data.get('code')} msg={data.get('msg') or data.get('message')}"
            if data.get("retCode") not in (None, 0, "0"):
                return f"retCode={data.get('retCode')} msg={data.get('retMsg')}"
            meta = data.get("metadata")
            if isinstance(meta, dict) and meta.get("error"):
                return str(meta["error"])
        return None

    def get(self, url: str, params: Optional[Dict[str, Any]] = None) -> Optional[Any]:
        last_error = None
        for attempt in range(1, self.retries + 1):
            try:
                time.sleep(RATE_LIMIT_SLEEP)
                resp = self.session.get(url, params=params, timeout=self.timeout)
                resp.raise_for_status()
                data = resp.json()
                err = self._api_error(data)
                if err:
                    raise ValueError(err)
                self.status["request_count"] += 1
                self.status["status"] = "ok"
                self.status["last_success"] = utcnow()
                self.status["last_error"] = None
                return data
            except Exception as exc:  # noqa: BLE001 - isolated collector must not crash pipeline
                last_error = f"{type(exc).__name__}: {str(exc)[:200]}"
                logger.warning("[%s] attempt %d/%d failed: %s", self.name, attempt, self.retries, last_error)
                if attempt < self.retries:
                    time.sleep(1.2 * attempt)
        self.status["status"] = "error"
        self.status["last_error"] = last_error
        return None

    def mark_unavailable(self, reason: str) -> None:
        self.status["status"] = "unavailable"
        self.status["last_error"] = reason
        self.status["notes"] = reason
