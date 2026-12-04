"""Shared HTTP client with retry, timeout, rate limiting and status tracking."""
from __future__ import annotations

import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import requests
from requests.exceptions import ConnectionError, Timeout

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
        self._preferred_host: Optional[str] = None
        self._dead_hosts: Dict[str, str] = {}
        self._host_fails: Dict[str, int] = {}
        self._timeouts = 0
        self._down = False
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
        if self._down:
            return None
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
                self._timeouts = 0
                return data
            except Exception as exc:  # noqa: BLE001 - isolated collector must not crash pipeline
                last_error = f"{type(exc).__name__}: {str(exc)[:200]}"
                logger.warning("[%s] attempt %d/%d failed: %s", self.name, attempt, self.retries, last_error)
                if attempt < self.retries:
                    time.sleep(1.2 * attempt)
        self.status["status"] = "error"
        self.status["last_error"] = last_error
        # Circuit breaker: an unreachable host must not eat the whole run budget
        # (3 retries x 20s per call, several calls per collector).
        if last_error and last_error.startswith(("Timeout", "ConnectionError")):
            self._timeouts += 1
            if self._timeouts >= 1:
                self._down = True
                self.status["status"] = "unavailable"
                self.status["notes"] = f"Unreachable from this network: {last_error[:120]}"
                logger.warning("[%s] marked unreachable for this run - skipping further calls", self.name)
        return None

    def get_from(self, bases: list[str], path: str, params: Optional[Dict[str, Any]] = None,
                 timeout: int = 8) -> Optional[Any]:
        """Try the same API path across several hosts, first success wins.

        Used for exchange geo-blocks: Binance's public data mirror
        (data-api.binance.vision) serves the identical REST surface when
        api.binance.com returns 451 in some CI regions.

        A 400/404 answer means the request itself is invalid (unknown symbol),
        so the remaining hosts are skipped instead of paying for another
        timeout. Hosts that keep timing out are marked dead for the rest of the
        run, which keeps the hourly job inside its time budget.
        """
        last_error = None
        ordered = list(bases)
        if self._preferred_host in ordered:
            ordered.remove(self._preferred_host)
            ordered.insert(0, self._preferred_host)
        alive = [b for b in ordered if b not in self._dead_hosts] or ordered
        for base in alive:
            try:
                time.sleep(RATE_LIMIT_SLEEP)
                resp = self.session.get(base.rstrip("/") + path, params=params, timeout=timeout)
                if resp.status_code in (400, 404):
                    logger.info("[%s] %s rejected the request (HTTP %s) - not retrying other hosts",
                                self.name, base, resp.status_code)
                    self.status["request_count"] += 1
                    return None
                resp.raise_for_status()
                data = resp.json()
                err = self._api_error(data)
                if err:
                    raise ValueError(err)
                self.status["request_count"] += 1
                self.status["status"] = "ok"
                self.status["last_success"] = utcnow()
                self.status["last_error"] = None
                self._preferred_host = base
                self._host_fails[base] = 0
                return data
            except Exception as exc:  # noqa: BLE001
                last_error = f"{base} {type(exc).__name__}: {str(exc)[:160]}"
                logger.warning("[%s] host failed: %s", self.name, last_error)
                if isinstance(exc, (Timeout, ConnectionError)):
                    fails = self._host_fails.get(base, 0) + 1
                    self._host_fails[base] = fails
                    if fails >= 3:
                        self._dead_hosts[base] = type(exc).__name__
                        logger.warning("[%s] %s marked unreachable for this run", self.name, base)
        self.status["status"] = "error"
        self.status["last_error"] = last_error
        return None

    def mark_unavailable(self, reason: str) -> None:
        self.status["status"] = "unavailable"
        self.status["last_error"] = reason
        self.status["notes"] = reason
