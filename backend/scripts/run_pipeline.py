"""Full 2.0 pipeline: collect -> calculate -> generate -> backtest -> validate.

Last-good backup is restored on ANY failure, so a broken API run never
overwrites valid published data.
"""
from __future__ import annotations

import json
import logging
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from config import PUBLIC_DATA_DIR, utc_now_iso  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("fwi.pipeline")
BACKUP = ROOT / "data" / "last_good"


def backup() -> None:
    BACKUP.mkdir(parents=True, exist_ok=True)
    for p in PUBLIC_DATA_DIR.glob("*.json"):
        shutil.copy2(p, BACKUP / p.name)
    logger.info("Backed up %d top-level JSON files", len(list(BACKUP.glob('*.json'))))


def restore() -> None:
    count = 0
    for p in BACKUP.glob("*.json"):
        shutil.copy2(p, PUBLIC_DATA_DIR / p.name)
        count += 1
    logger.warning("Restored %d last-good JSON files after failure", count)


def main() -> int:
    started = utc_now_iso()
    backup()
    try:
        from collect_data import collect
        from calculate_index import calculate
        from generate_json import generate_all
        from validate_data import validate
        from backtest.backtest_v2 import run as run_backtest_v2

        collect()
        result = calculate()
        latest = generate_all(result)
        bt = run_backtest_v2()
        report = validate()
        if not report["valid"]:
            raise RuntimeError(f"validation failed: {report['errors']}")
        # Update backup only after a successful, validated run.
        for p in PUBLIC_DATA_DIR.glob("*.json"):
            shutil.copy2(p, BACKUP / p.name)
        log = {
            "started_at": started, "finished_at": utc_now_iso(), "status": "success",
            "fwi": latest["fwi"]["value"], "as_of": latest["as_of"],
            "model_status": latest["status"]["model_status"],
            "backtest_status": bt.get("status"),
            "history_rows": report.get("history_rows"),
            "validation": report,
        }
        logger.info("Pipeline success: FWI=%s status=%s as_of=%s",
                    log["fwi"], log["model_status"], log["as_of"])
    except Exception as exc:  # noqa: BLE001
        logger.exception("Pipeline failed")
        restore()
        log = {"started_at": started, "finished_at": utc_now_iso(),
               "status": "failed", "error": str(exc)[:500]}
        return 1
    finally:
        (ROOT / "data" / "pipeline_log.json").write_text(
            json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
