"""FWI 2.0 self-test suite.

Run from project root:
    python backend/scripts/selftest.py

Covers: formula consistency, index ranges, attribution residual, mirror
de-overlap, status tri-state, missing-data behaviour, collector failure
isolation, history preservation, weekly/monthly aggregation and JSON
contract validation. No network calls are made.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

DATA = ROOT / "public" / "data"
RESULTS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    RESULTS.append((name, bool(ok), detail))


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def main() -> int:
    latest = load("latest.json")
    history = load("history.json")
    attribution = load("attribution.json")
    mirror = load("mirror.json")
    status = load("data_status.json")
    backtest = load("backtest.json")

    # 1. FWI = sum(weight_i * factor_i) using published effective weights
    fwi = latest["fwi"]["value"]
    recon = 0.0
    wsum = 0.0
    for key, f in latest["factors"].items():
        w = f["weight"]
        wsum += w
        if f.get("score") is not None and w is not None:
            recon += f["score"] * w
    check("factor weights sum to 1.0", abs(wsum - 1.0) < 1e-6, f"sum={wsum:.6f}")
    check("FWI reconstructs from weighted factors", abs(recon - fwi) < 0.05,
          f"published={fwi:.4f} reconstructed={recon:.4f}")

    # 2. Core index ranges
    cm = latest["cm"]["value"]
    fri = latest["fri"]["value"]
    check("FWI in [0,100]", 0 <= fwi <= 100, f"FWI={fwi}")
    check("CM in [-100,100]", -100 <= cm <= 100, f"CM={cm}")
    check("FRI in [0,100]", 0 <= fri <= 100, f"FRI={fri}")

    # 3. Tri-state status present and coverage honest (not hard-coded 1.0)
    st = latest["status"]
    check("tri-state status fields exist",
          all(k in st for k in ("model_status", "data_coverage", "history_status")),
          f"model={st['model_status']} hist={st['history_status']}")
    cov = st["data_coverage"]["ratio"]
    check("coverage is a real weighted ratio in (0,1]", 0 < cov <= 1.0, f"coverage={cov}")
    # Instead of asserting "never 1.0" (which only held while data was incomplete),
    # verify the ratio is actually derived from per-factor coverage x weights.
    derived = sum(f["weight"] * f["coverage"] for f in latest["factors"].values()
                  if f.get("weight") is not None and f.get("coverage") is not None)
    check("coverage derived from factor coverage, not hard-coded",
          abs(derived - cov) < 0.005, f"reported={cov:.4f} derived={derived:.4f}")

    # 4. Attribution: sum(factor totals) + residual == published delta
    for win_key, win in attribution["windows"].items():
        tot = sum(x["total"] for x in win["factors"])
        delta = win["published_delta"]
        residual = win["residual"]
        check(f"attribution {win_key} closes",
              abs(tot - delta) < 0.05 and abs(residual) < 0.05,
              f"sum={tot:.4f} delta={delta:.4f} residual={residual:.4f}")

    # 5. Cycle mirror: matches are de-overlapped (>=45 days apart)
    matches = mirror.get("matches", [])
    dates = sorted(m["date"] for m in matches)
    gaps = []
    from datetime import date
    for a, b in zip(dates, dates[1:]):
        d1, d2 = date.fromisoformat(a), date.fromisoformat(b)
        gaps.append((d2 - d1).days)
    check("mirror sample count disclosed", "candidate_pool" in mirror.get("summary", {}))
    check("mirror matches de-overlapped >=45d",
          all(g >= 45 for g in gaps) if gaps else True,
          f"n={len(matches)} min_gap={min(gaps) if gaps else 'n/a'}")

    # 6. History is append-merge, never truncated, chronological
    rows = history["rows"]
    ts = [r["timestamp"] for r in rows]
    check("history chronological & unique",
          ts == sorted(ts) and len(set(ts)) == len(ts), f"rows={len(rows)}")
    era2023 = sum(1 for r in rows if r["date"][:4] == "2023")
    check("v1 published history preserved (no deletion on upgrade)",
          len(rows) >= 1200 and era2023 > 0,
          f"rows={len(rows)} 2023_rows={era2023} start={rows[0]['date']}")

    # 7. Weekly / monthly are real aggregations, smaller than daily
    wk = load("history_weekly.json")["rows"]
    mo = load("history_monthly.json")["rows"]
    check("weekly aggregation real", 0 < len(wk) < len(rows), f"weekly={len(wk)} daily={len(rows)}")
    check("monthly aggregation real", 0 < len(mo) < len(wk), f"monthly={len(mo)} weekly={len(wk)}")

    # 8. Backtest: walk-forward folds, OOS, no fake 100% drawdown
    folds = backtest.get("walk_forward", {}).get("folds", [])
    check("walk-forward folds exist", len(folds) >= 3, f"folds={len(folds)}")
    check("OOS test set present", (backtest.get("oos", {}).get("rows") or 0) > 0)
    bh = backtest["horizons"]["30d"]["btc_buy_hold"]
    mdd = bh.get("max_drawdown_pct")
    check("no fabricated -100% drawdown from overlapping windows",
          mdd is None or mdd > -99, f"mdd={mdd}")

    # 9. Missing-data unit tests: normalization must NOT invent a 50 score
    import numpy as np
    import pandas as pd
    from indicators.normalization import rolling_percentile, winsorize

    empty = pd.Series([], dtype=float)
    out = rolling_percentile(empty, window=60)
    check("empty series yields no fake score",
          out is None or (hasattr(out, "empty") and out.empty) or
          (hasattr(out, "__len__") and len(out) == 0),
          f"type={type(out).__name__}")

    short = pd.Series([1.0, 2.0, 3.0])
    out2 = rolling_percentile(short, window=60, min_periods=30)
    vals = [v for v in (out2.dropna().tolist() if hasattr(out2, "dropna") else [])]
    check("insufficient history yields NaN (WARMING UP), not 50", len(vals) == 0,
          f"non-null={len(vals)}")

    s = pd.Series([1.0, 2.0, 3.0, 1000.0, 4.0, 5.0])
    w = winsorize(s, 0.1, 0.9)
    check("winsorize clamps extreme values", w.max() < 1000, f"max={w.max()}")

    # 10. Collector failure isolation: a broken endpoint must not raise out
    from collectors.base import BaseCollector

    class _Broken(BaseCollector):
        def __init__(self):
            super().__init__("broken-test", timeout=1, retries=1)

        def collect(self):
            return self.get("https://127.0.0.1:1/definitely-down")  # noqa: S

    broken = _Broken()
    try:
        broken.collect()
        isolated = True
    except Exception:
        isolated = False
    check("collector failure is contained (no uncaught exception)", isolated)
    check("failed collector is marked error, no fake data",
          broken.status.get("status") in ("error", "unavailable", "degraded"),
          f"status={broken.status.get('status')}")

    # 11. JSON contract validation
    from scripts.validate_data import validate
    v = validate()
    check("validate_data passes", v["valid"] and not v["errors"],
          f"errors={v['errors']} warnings={len(v.get('warnings', []))}")

    # report
    print("=" * 68)
    print("FWI 2.0 SELF-TEST")
    print("=" * 68)
    passed = 0
    for name, ok, detail in RESULTS:
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f"  ({detail})" if detail else ""))
        passed += int(ok)
    print("-" * 68)
    print(f"  {passed}/{len(RESULTS)} passed")
    print("=" * 68)
    return 0 if passed == len(RESULTS) else 1


if __name__ == "__main__":
    raise SystemExit(main())
