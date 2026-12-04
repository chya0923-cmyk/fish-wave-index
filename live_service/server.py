"""FWI live service — minute-level index values from the SAME pipeline code.

Why this exists
---------------
The static site can only refresh as fast as GitHub Actions lets it: a cron that
is throttled to 2-3 runs a day, plus a 1-2 minute Pages deploy per run. That is
fine for a daily snapshot and useless for "live".

This process runs `collect -> calculate -> generate` on a fixed interval inside
a long-lived container and serves the resulting JSON over HTTP. It deliberately
does NOT reimplement any math: it imports the very modules the batch pipeline
uses, so the published FWI can never diverge from the GitHub-Actions one.

Endpoints
---------
  GET /v1/health            service + data freshness (never cached)
  GET /v1/manifest.json     which datasets are served, with timestamps
  GET /v1/<name>.json       latest.json, market.json, assets.json, factors.json,
                            data_status.json, heatmap.json, events.json,
                            attribution.json
  GET /                     short JSON index (for humans poking the root)

Environment
-----------
  PORT              listen port                (default 8080)
  REFRESH_SECONDS   recompute interval         (default 300 = 5 min)
  ALLOW_ORIGIN      CORS origin                (default *)
  SKIP_COLLECT      "1" = serve the committed snapshot without calling any API
                    (useful for local UI work / smoke tests)
  MIN_REFRESH_OK_SECONDS  treat a run as healthy only if it finished within this
                    window (default 3x interval)

Design notes
------------
* stdlib only (`http.server`) — no FastAPI/uvicorn to install on the host.
* Serves from disk, so a container restart still answers immediately from the
  snapshot baked into the image.
* A failed run never blanks the site: last good files stay untouched, the error
  surfaces in /v1/health, and the next cycle retries with backoff.
"""
from __future__ import annotations

import datetime as dt
import json
import logging
import os
import signal
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
SCRIPTS = BACKEND / "scripts"
# `config`, `engine`, `indicators` live in backend/; the pipeline entry points
# (collect_data, calculate_index, generate_json) live in backend/scripts/.
for p in (str(BACKEND), str(SCRIPTS)):
    if p not in sys.path:
        sys.path.insert(0, p)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [live] %(message)s",
)
logger = logging.getLogger("fwi.live")

PORT = int(os.environ.get("PORT", "8080"))
REFRESH_SECONDS = max(60, int(os.environ.get("REFRESH_SECONDS", "300")))
ALLOW_ORIGIN = os.environ.get("ALLOW_ORIGIN", "*")
SKIP_COLLECT = os.environ.get("SKIP_COLLECT", "0") == "1"
MIN_OK_SECONDS = int(os.environ.get("MIN_REFRESH_OK_SECONDS", str(REFRESH_SECONDS * 3)))

# Files exposed over /v1/. Heavy research artifacts (history, backtest,
# methodology) stay on the static site — they change daily at most.
SERVED = {
    "latest.json",
    "market.json",
    "assets.json",
    "factors.json",
    "data_status.json",
    "heatmap.json",
    "events.json",
    "attribution.json",
    "mirror.json",
}

DATA_DIR: Path | None = None  # resolved after config import
STATE_LOCK = threading.Lock()
STATE: Dict[str, Any] = {
    "started_at": None,
    "last_run_at": None,
    "last_ok_at": None,
    "last_error": None,
    "runs": 0,
    "failures": 0,
    "duration_seconds": None,
    "refreshing": False,
}


def _iso_now() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _public_dir() -> Path:
    global DATA_DIR
    if DATA_DIR is None:
        from config import PUBLIC_DATA_DIR  # noqa: PLC0415

        DATA_DIR = PUBLIC_DATA_DIR
    return DATA_DIR


def _read_json(path: Path) -> Dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _data_age_seconds() -> float | None:
    try:
        d = _read_json(_public_dir() / "latest.json")
        gen = dt.datetime.fromisoformat(str(d["generated_at"]).replace("Z", "+00:00"))
        return (dt.datetime.now(dt.timezone.utc) - gen).total_seconds()
    except Exception:
        return None


def refresh_once() -> None:
    """Run one collect -> calculate -> generate cycle (no backtest)."""
    started = time.time()
    with STATE_LOCK:
        STATE["refreshing"] = True
        STATE["runs"] += 1
        STATE["last_run_at"] = _iso_now()
    try:
        if SKIP_COLLECT:
            logger.info("SKIP_COLLECT=1, serving committed snapshot without refreshing")
            with STATE_LOCK:
                STATE["last_ok_at"] = _iso_now()
            return

        from collect_data import collect  # noqa: PLC0415
        from calculate_index import calculate  # noqa: PLC0415
        from generate_json import generate_all  # noqa: PLC0415

        collect()
        result = calculate()
        latest = generate_all(result)
        with STATE_LOCK:
            STATE["last_ok_at"] = _iso_now()
            STATE["last_error"] = None
            STATE["duration_seconds"] = round(time.time() - started, 1)
        logger.info(
            "refresh ok in %.1fs: FWI=%s stage=%s as_of=%s",
            time.time() - started,
            latest["fwi"]["value"],
            latest["fwi"]["stage"]["cn"],
            latest["as_of"],
        )
    except Exception as exc:  # noqa: BLE001
        with STATE_LOCK:
            STATE["failures"] += 1
            STATE["last_error"] = f"{type(exc).__name__}: {str(exc)[:300]}"
            STATE["duration_seconds"] = round(time.time() - started, 1)
        # Last good JSON is untouched on disk — the site keeps serving it.
        logger.exception("refresh failed after %.1fs", time.time() - started)
    finally:
        with STATE_LOCK:
            STATE["refreshing"] = False


def refresh_loop() -> None:
    consecutive_failures = 0
    while True:
        before = STATE["failures"]
        refresh_once()
        failed = STATE["failures"] > before
        consecutive_failures = consecutive_failures + 1 if failed else 0
        # Back off up to 4x the interval so a broken upstream does not turn into
        # a request storm against every venue.
        if SKIP_COLLECT:
            backoff = REFRESH_SECONDS
        else:
            backoff = REFRESH_SECONDS * min(4, max(1, 2 ** consecutive_failures))
        logger.info("next refresh in %ss", backoff)
        time.sleep(backoff)


def health_payload() -> Dict[str, Any]:
    age = _data_age_seconds()
    with STATE_LOCK:
        snapshot = dict(STATE)
    if SKIP_COLLECT:
        status = "static-mode"
    elif snapshot["last_ok_at"] is None:
        status = "warming"
    elif age is not None and age > MIN_OK_SECONDS:
        status = "degraded"
    else:
        status = "ok"
    try:
        from config import MODEL_VERSION  # noqa: PLC0415

        model = MODEL_VERSION
    except Exception:
        model = "unknown"
    return {
        "status": status,
        "model_version": model,
        "interval_seconds": REFRESH_SECONDS,
        "data_age_seconds": round(age, 1) if age is not None else None,
        **snapshot,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "fwi-live/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:  # noqa: A003
        logger.info("%s - %s", self.address_string(), fmt % args)

    # ---- helpers ----
    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", ALLOW_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Expose-Headers", "X-FWI-Data-Age, X-FWI-Generated-At")

    def _send_json(self, payload: Dict[str, Any], code: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, body: bytes, generated_at: str, age: float | None) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-FWI-Generated-At", generated_at)
        if age is not None:
            self.send_header("X-FWI-Data-Age", f"{age:.0f}")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    # ---- routes ----
    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        try:
            if path in ("/", "/index.json"):
                self._send_json({
                    "service": "fwi-live",
                    "endpoints": ["/v1/health", "/v1/manifest.json", "/v1/latest.json"],
                    "hint": "add ?cb=<ts> to bypass any intermediate cache",
                })
                return
            if path == "/v1/health":
                self._send_json(health_payload())
                return
            if path == "/v1/manifest.json":
                self._send_json(self._manifest())
                return
            if path.startswith("/v1/"):
                name = path[len("/v1/"):]
                if name in SERVED:
                    self._send_file(name)
                    return
            self._send_json({"error": "not found", "path": path}, 404)
        except FileNotFoundError:
            self._send_json({"error": "snapshot not generated yet", "path": path}, 503)
        except Exception as exc:  # noqa: BLE001
            logger.exception("request failed: %s", path)
            self._send_json({"error": "internal error", "detail": str(exc)[:200]}, 500)

    def _send_file(self, name: str) -> None:
        p = _public_dir() / name
        body = p.read_bytes()
        generated_at, age = "unknown", None
        try:
            latest = _read_json(_public_dir() / "latest.json")
            generated_at = str(latest.get("generated_at", "unknown"))
            age = _data_age_seconds()
        except Exception:
            pass
        self._send_bytes(body, generated_at, age)

    def _manifest(self) -> Dict[str, Any]:
        files = {}
        for name in sorted(SERVED):
            p = _public_dir() / name
            if p.exists():
                files[name] = {
                    "bytes": p.stat().st_size,
                    "modified": dt.datetime.fromtimestamp(
                        p.stat().st_mtime, dt.timezone.utc
                    ).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
                }
        with STATE_LOCK:
            last_ok = STATE["last_ok_at"]
        return {
            "service": "fwi-live",
            "interval_seconds": REFRESH_SECONDS,
            "last_ok_at": last_ok,
            "data_age_seconds": _data_age_seconds(),
            "files": files,
        }


def _install_signal_handlers(server: ThreadingHTTPServer) -> None:
    def shutdown(signum, _frame):
        logger.info("signal %s received, shutting down", signum)
        threading.Thread(target=server.shutdown, daemon=True).start()

    for sig in (signal.SIGTERM, signal.SIGINT):
        try:
            signal.signal(sig, shutdown)
        except (ValueError, OSError):
            pass


def main() -> int:
    # Fail fast with a clear message if the snapshot is missing entirely.
    latest = _public_dir() / "latest.json"
    if not latest.exists():
        logger.error("no public/data/latest.json in image; run the pipeline once first")
        return 2

    with STATE_LOCK:
        STATE["started_at"] = _iso_now()

    logger.info(
        "starting on :%s interval=%ss skip_collect=%s data=%s",
        PORT, REFRESH_SECONDS, SKIP_COLLECT, _public_dir(),
    )

    worker = threading.Thread(target=refresh_loop, name="refresh", daemon=True)
    worker.start()

    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    _install_signal_handlers(server)
    try:
        server.serve_forever(poll_interval=0.5)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
