"""Validate 2.0 JSON structure, missing-data rules and timestamp consistency."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from config import MODEL_VERSION, PUBLIC_DATA_DIR  # noqa: E402

REQUIRED = [
    "latest.json", "history.json", "market.json", "factors.json",
    "data_status.json", "assets.json", "backtest.json",
    "attribution.json", "mirror.json", "heatmap.json", "report.json",
    "events.json", "model_versions.json", "methodology.json",
    "history_segments/index.json",
]
STATUS_VOCAB = {"NORMAL", "WARMING UP", "DATA INSUFFICIENT", "API ERROR", "STALE DATA"}


def validate() -> Dict[str, Any]:
    errors: List[str] = []
    warnings: List[str] = []
    loaded: Dict[str, Any] = {}
    for name in REQUIRED:
        path = PUBLIC_DATA_DIR / name
        if not path.exists():
            errors.append(f"missing file: {name}")
            continue
        try:
            loaded[name] = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            errors.append(f"invalid JSON {name}: {exc}")

    latest = loaded.get("latest.json", {})
    if latest:
        if latest.get("model_version") != MODEL_VERSION:
            errors.append("model version mismatch in latest.json")
        if not latest.get("formula_version"):
            errors.append("formula_version missing in latest.json")
        v = latest.get("fwi", {}).get("value")
        if v is not None and not (0 <= v <= 100):
            errors.append(f"FWI out of range: {v}")
        if v is None:
            warnings.append("FWI is null - DATA INSUFFICIENT (no fake score generated)")
        ms = latest.get("status", {}).get("model_status")
        if ms and ms not in STATUS_VOCAB:
            errors.append(f"unknown MODEL_STATUS: {ms}")
        cov = latest.get("status", {}).get("data_coverage", {}).get("ratio")
        if cov is not None and not (0 <= cov <= 1):
            errors.append(f"coverage out of range: {cov}")

    hist = loaded.get("history.json", {})
    rows = hist.get("rows", []) if isinstance(hist, dict) else []
    dates = [r.get("date") for r in rows if r.get("date")]
    if dates != sorted(dates):
        errors.append("history dates not sorted")
    if len(dates) != len(set(dates)):
        errors.append("duplicate history dates")
    if rows and not hist.get("history_preserved"):
        warnings.append("history_preserved flag missing")

    status = loaded.get("data_status.json", {})
    if status and status.get("computation_status") not in ("OK", "DATA INSUFFICIENT"):
        errors.append("unknown computation status")
    quality = status.get("quality", {})
    if quality:
        failed = [c["name"] for c in quality.get("checks", []) if c.get("status") == "FAIL"]
        if failed:
            errors.append(f"quality checks FAILED: {failed}")

    # No fake scores: null is acceptable, zero-filled sub-indicators suspicious.
    for name, f in (latest.get("factors") or {}).items():
        subs = f.get("sub_indicators") or {}
        if subs and all(v.get("score_latest") == 0 for v in subs.values()):
            warnings.append(f"{name}: all sub-indicator scores are exactly 0 - verify missing-data handling")

    # Attribution must mathematically explain the published delta.
    attr = loaded.get("attribution.json", {})
    d1 = (attr.get("windows") or {}).get("1d")
    if d1 and abs(d1.get("residual", 0)) > 0.5:
        errors.append(f"attribution residual too large: {d1.get('residual')}")

    # Events outside index coverage must never carry a fabricated FWI.
    events = loaded.get("events.json", {}).get("events", [])
    for e in events:
        if not e.get("in_index_history") and e.get("fwi") is not None:
            errors.append(f"fabricated FWI for out-of-coverage event {e.get('date')}")

    # Mirror must state its sample count and disclaimer.
    mirror = loaded.get("mirror.json", {})
    if mirror.get("status") == "OK" and not mirror.get("disclaimer"):
        errors.append("mirror.json missing disclaimer")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "checked_files": REQUIRED,
        "history_rows": len(rows),
        "as_of": latest.get("as_of"),
        "model_status": latest.get("status", {}).get("model_status"),
        "data_coverage": cov,
        "quality_checks": f"{quality.get('checks_passed', 0)}/{quality.get('checks_total', 0)}",
    }


if __name__ == "__main__":
    result = validate()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    sys.exit(0 if result["valid"] else 1)
