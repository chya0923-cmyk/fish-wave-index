"""Validate generated JSON structure, missing-data rules and timestamp consistency."""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from config import MODEL_VERSION, PUBLIC_DATA_DIR  # noqa: E402

REQUIRED = ["latest.json", "history.json", "market.json", "factors.json", "data_status.json", "assets.json"]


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
    if latest and latest.get("model_version") != MODEL_VERSION:
        errors.append("model version mismatch in latest.json")
    if latest and latest.get("fwi", {}).get("value") is not None:
        v = latest["fwi"]["value"]
        if not (0 <= v <= 100):
            errors.append(f"FWI out of range: {v}")
    else:
        warnings.append("FWI is null - data insufficient (no fake score generated)")

    hist = loaded.get("history.json", {})
    rows = hist.get("rows", []) if isinstance(hist, dict) else []
    dates = [r.get("date") for r in rows if r.get("date")]
    if dates != sorted(dates):
        errors.append("history dates not sorted")
    if len(dates) != len(set(dates)):
        errors.append("duplicate history dates")

    status = loaded.get("data_status.json", {})
    if status and status.get("computation_status") not in ("OK", "DATA INSUFFICIENT"):
        errors.append("unknown computation status")

    # No fake scores: null is acceptable, zero-filled sub-indicators are suspicious.
    for name, f in (latest.get("factors") or {}).items():
        subs = f.get("sub_indicators") or {}
        if subs and all(v.get("score_latest") == 0 for v in subs.values()):
            warnings.append(f"{name}: all sub-indicator scores are exactly 0 - verify missing-data handling")

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "checked_files": REQUIRED,
        "history_rows": len(rows),
        "as_of": latest.get("as_of"),
    }


if __name__ == "__main__":
    result = validate()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    sys.exit(0 if result["valid"] else 1)
