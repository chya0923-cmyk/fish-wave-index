"""Generate all public JSON artifacts consumed by the React frontend.

No random numbers, no hardcoded scores. Every value comes from computed series.
"""
from __future__ import annotations

import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

import numpy as np
import pandas as pd

BACKEND_ROOT = Path(__file__).resolve().parents[1]
ROOT = BACKEND_ROOT.parent
sys.path.insert(0, str(BACKEND_ROOT))

from config import DATA_DIR, FACTOR_WEIGHTS, MODEL_VERSION, PUBLIC_DATA_DIR, utc_now_iso  # noqa: E402
from indicators.normalization import last  # noqa: E402
from engine.cycle_state import classify  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("fwi.json")


def clean(obj: Any) -> Any:
    if obj is None:
        return None
    if isinstance(obj, (np.bool_, bool)):
        return bool(obj)
    if isinstance(obj, (np.integer, int)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        f = float(obj)
        return None if np.isnan(f) or np.isinf(f) else round(f, 4)
    if isinstance(obj, pd.Timestamp):
        return obj.isoformat()
    if isinstance(obj, dict):
        return {str(k): clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set, pd.Index)):
        return [clean(x) for x in obj]
    if isinstance(obj, pd.Series):
        return [clean(x) for x in obj.tolist()]
    return obj


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(clean(payload), ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Wrote %s (%d bytes)", path.relative_to(ROOT), path.stat().st_size)


def _series_delta(s: pd.Series, days: int) -> Any:
    t = s.dropna()
    if len(t) <= days:
        return None
    return float(t.iloc[-1] - t.iloc[-1 - days])


def _date_str(ts: pd.Timestamp) -> str:
    return ts.strftime("%Y-%m-%d")


def _history_rows(result: Dict[str, Any]) -> list[Dict[str, Any]]:
    fwi = result["fwi"]["series"].dropna()
    if fwi.empty:
        return []
    cm = result["cm"]["series"]
    fri = result["fri"]["series"]
    factor_series = {k: v["series"] for k, v in result["factors"].items()}
    btc = result["data"].get("BTCUSDT", pd.DataFrame())
    close = btc["close"].sort_index() if "close" in btc.columns else pd.Series(dtype=float)

    rows: list[Dict[str, Any]] = []
    for ts, f in fwi.items():
        price = None
        if not close.empty:
            # pandas 2.x returns NaT from asof() when ts is outside the index;
            # pandas 3.x may return None or the nearest label. Handle all cases.
            try:
                idx = close.index.asof(ts)
                if idx is not None and not pd.isna(idx) and idx in close.index:
                    val = close.loc[idx]
                    if not pd.isna(val):
                        price = float(val)
            except (KeyError, TypeError, ValueError):
                price = None
        row: Dict[str, Any] = {
            "date": _date_str(ts),
            "timestamp": ts.isoformat(),
            "fwi": round(float(f), 2),
            "cm": clean(cm.asof(ts)) if not cm.empty else None,
            "fri": clean(fri.asof(ts)) if not fri.empty else None,
            "stage": classify(float(f))["en"],
            "btc_price": round(price, 2) if price else None,
        }
        for name, s in factor_series.items():
            row[name] = clean(s.asof(ts)) if s is not None and not s.empty else None
        # Forward returns are OUT-OF-SAMPLE outcomes for replay/backtest only.
        # Use positional slicing from the resolved bar to stay pandas-version safe.
        if not close.empty and price and idx is not None and not pd.isna(idx):
            try:
                pos = close.index.get_loc(idx)
                future = close.iloc[pos + 1:]
                for d in (7, 30, 90):
                    if len(future) >= d:
                        row[f"fwd_{d}d_pct"] = round((float(future.iloc[d - 1]) / price - 1) * 100, 2)
                    else:
                        row[f"fwd_{d}d_pct"] = None
            except (KeyError, TypeError, ValueError):
                pass
        rows.append(row)
    return rows


def generate_all(result: Dict[str, Any]) -> Dict[str, Any]:
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    fwi, cm, fri, cycle = result["fwi"], result["cm"], result["fri"], result["cycle"]
    factors = result["factors"]
    data = result["data"]

    market_path = DATA_DIR / "market.json"
    market_raw: Dict[str, Any] = {}
    if market_path.exists():
        market_raw = json.loads(market_path.read_text(encoding="utf-8"))

    generated_at = utc_now_iso()
    as_of_ts = fwi["series"].dropna().index[-1] if not fwi["series"].dropna().empty else None
    as_of = as_of_ts.isoformat() if as_of_ts is not None else generated_at

    factor_out: Dict[str, Any] = {}
    for name, f in factors.items():
        s = f["series"].dropna()
        prev7 = _series_delta(s, 7)
        factor_out[name] = {
            "name": {"trend": "趋势结构", "breadth": "市场广度", "spot_flow": "现货资金",
                     "leverage": "杠杆风险", "valuation": "情绪估值"}[name],
            "score": round(float(s.iloc[-1]), 2) if len(s) else None,
            "change_7d": round(prev7, 2) if prev7 is not None else None,
            "contribution": fwi["contributions"].get(name),
            "weight": FACTOR_WEIGHTS[name],
            "coverage": clean(last(f["coverage"])),
            "sub_indicators": {
                k: {
                    "raw_latest": clean(last(v)),
                    "score_latest": clean(last(f["scores"][k])),
                    "weight": f["weights"][k],
                }
                for k, v in f["raw"].items()
            },
            "sources": f["sources"],
            "proxy_notes": f.get("proxy_notes", {}),
            "status": "OK" if len(s) else "DATA INSUFFICIENT",
        }

    latest = {
        "model_version": MODEL_VERSION,
        "as_of": as_of,
        "generated_at": generated_at,
        "fwi": {
            "value": fwi["latest"],
            "status": fwi["status"],
            "change_24h": round(_series_delta(fwi["series"], 1) or 0, 2) if fwi["publishable"] else None,
            "change_7d": round(_series_delta(fwi["series"], 7) or 0, 2) if fwi["publishable"] else None,
            "stage": cycle["stage"],
            "direction": cycle["direction"],
            "coverage_ratio": fwi["coverage_ratio"],
            "valid_factors": fwi["valid_factors"],
            "warning": cycle["warning"],
        },
        "cm": {"value": cm["latest"], "status": cm["status"]},
        "fri": {"value": fri["latest"], "status": fri["status"], "weights": fri["weights"]},
        "factors": factor_out,
        "market": {
            "btc": market_raw.get("btc", {}),
            "eth": market_raw.get("eth", {}),
            "global": market_raw.get("global", {}),
        },
    }
    write_json(PUBLIC_DATA_DIR / "latest.json", latest)

    rows = _history_rows(result)
    write_json(PUBLIC_DATA_DIR / "history.json", {
        "model_version": MODEL_VERSION,
        "count": len(rows),
        "as_of": as_of,
        "note": "fwd_* fields are out-of-sample outcomes for replay/backtest, not available at that date.",
        "rows": rows,
    })

    write_json(PUBLIC_DATA_DIR / "market.json", {
        "model_version": MODEL_VERSION,
        "collected_at": market_raw.get("collected_at"),
        "btc": market_raw.get("btc", {}),
        "eth": market_raw.get("eth", {}),
        "global": market_raw.get("global", {}),
        "cross_check": market_raw.get("cross_check", []),
    })

    write_json(PUBLIC_DATA_DIR / "factors.json", {
        "model_version": MODEL_VERSION,
        "as_of": as_of,
        "weights": FACTOR_WEIGHTS,
        "factors": factor_out,
    })

    statuses = market_raw.get("source_statuses", [])
    all_series_count = sum(len(f["raw"]) for f in factors.values())
    write_json(PUBLIC_DATA_DIR / "data_status.json", {
        "model_version": MODEL_VERSION,
        "generated_at": generated_at,
        "as_of": as_of,
        "computation_status": "OK" if fwi["publishable"] else "DATA INSUFFICIENT",
        "fwi_status": fwi["status"],
        "valid_factors": fwi["valid_factors"],
        "valid_factor_count": fwi["factor_count"],
        "coverage_ratio": fwi["coverage_ratio"],
        "raw_indicator_count": all_series_count,
        "sources": statuses,
        "history_start": rows[0]["date"] if rows else None,
        "history_end": rows[-1]["date"] if rows else None,
        "note": "Actual data timestamp is shown, not the scheduled trigger time.",
    })

    universe = data.get("UNIVERSE", [])
    asset_rows = []
    for a in universe:
        sym = a["symbol"]
        hist = data["ASSET_HISTORY"].get(sym, pd.DataFrame())
        above50 = above200 = None
        if not hist.empty and "close" in hist.columns:
            c = hist["close"].dropna()
            if len(c) > 50:
                above50 = bool(c.iloc[-1] > c.ewm(span=50, adjust=False).mean().iloc[-1])
            if len(c) > 150:
                above200 = bool(c.iloc[-1] > c.rolling(200, min_periods=150).mean().iloc[-1])
        asset_rows.append({
            "symbol": sym, "name": a.get("name"), "rank": a.get("rank"),
            "price": a.get("price"), "market_cap": a.get("market_cap"),
            "volume_24h": a.get("volume_24h"), "change_30d": a.get("change_30d"),
            "above_ema50": above50, "above_sma200": above200,
            "history_bars": len(hist),
        })
    write_json(PUBLIC_DATA_DIR / "assets.json", {
        "as_of": as_of,
        "universe": "TOP-20 current constituents, stablecoins/wrapped/leveraged excluded",
        "survivorship_bias": True,
        "assets": asset_rows,
    })

    # Snapshots (idempotent for the current day/week/month)
    if as_of_ts is not None:
        for key, folder, label in (
            ("daily", "daily", as_of_ts.strftime("%Y-%m-%d")),
            ("weekly", "weekly", f"{as_of_ts.isocalendar().year}-W{as_of_ts.isocalendar().week:02d}"),
            ("monthly", "monthly", as_of_ts.strftime("%Y-%m")),
        ):
            snap = dict(latest)
            snap["snapshot_type"] = key
            snap["snapshot_id"] = label
            write_json(PUBLIC_DATA_DIR / "snapshots" / folder / f"{label}.json", snap)

    return latest


if __name__ == "__main__":
    from calculate_index import calculate
    generate_all(calculate())
    print("JSON artifacts generated in", PUBLIC_DATA_DIR)
