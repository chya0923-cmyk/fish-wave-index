"""FISH WAVE CYCLE MIRROR - historically similar cycle states.

Similarity is a weighted, standardised multi-dimensional distance over
FWI / CM / FRI / five factor scores / momentum direction. NOT a forecast.

Guards:
  * standardisation is PAST-ONLY (expanding mean/std, min 60 samples)
  * only dates >= 90 days before the latest bar are eligible (no current-cycle leakage)
  * candidates need at least 6 of 9 comparable dimensions and a real forward 30d outcome
  * selected matches are de-overlapped (>= 45 days apart) so overlapping windows
    cannot inflate apparent significance
"""
from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import FACTOR_CN  # noqa: E402

FEATURES = {
    "fwi": 0.22, "cm": 0.14, "fri": 0.08,
    "trend": 0.10, "breadth": 0.10, "spot_flow": 0.10,
    "leverage": 0.08, "valuation": 0.08, "cm_direction": 0.10,
}
MIN_DIMS = 6
EXCLUDE_RECENT_DAYS = 90
DEOVERLAP_DAYS = 45
TOP_K = 8


def _frame(rows: List[Dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(rows)
    for c in ["date", "stage", "btc_price", "fwd_7d_pct", "fwd_30d_pct", "fwd_90d_pct"]:
        if c not in df.columns:
            df[c] = np.nan
    for c in ["fwi", "cm", "fri"] + list(FACTOR_CN.keys()):
        df[c] = pd.to_numeric(df.get(c), errors="coerce")
    df["cm_direction"] = df["cm"] - df["cm"].shift(7)
    return df


def _past_only_z(s: pd.Series, min_periods: int = 60) -> pd.Series:
    mu = s.expanding(min_periods=min_periods).mean()
    sd = s.expanding(min_periods=min_periods).std(ddof=0).replace(0, np.nan)
    return ((s - mu) / sd).clip(-3, 3)


def _max_drawdown(prices: List[Any]) -> float | None:
    clean = [float(p) for p in prices if p is not None and not pd.isna(p) and float(p) > 0]
    if len(clean) < 5:
        return None
    peak, mdd = clean[0], 0.0
    for p in clean:
        peak = max(peak, p)
        mdd = min(mdd, p / peak - 1.0)
    return round(mdd * 100, 2)


def compute_mirror(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    if len(rows) < 150:
        return {
            "status": "DATA INSUFFICIENT",
            "reason": f"仅 {len(rows)} 条历史记录，相似周期分析至少需要 150 条",
            "sample_size": len(rows), "matches": [],
        }
    df = _frame(rows)
    z = pd.DataFrame({c: _past_only_z(df[c]) for c in FEATURES}, index=df.index)
    cur = z.iloc[-1]
    cur_date = str(df.iloc[-1]["date"])
    cur_avail = [c for c in FEATURES if not pd.isna(cur[c])]

    candidates: List[Dict[str, Any]] = []
    for i in range(0, len(df) - EXCLUDE_RECENT_DAYS):
        row = z.iloc[i]
        dims = [c for c in FEATURES if c in cur_avail and not pd.isna(row[c])]
        if len(dims) < MIN_DIMS:
            continue
        fwd30 = df.iloc[i].get("fwd_30d_pct")
        if pd.isna(fwd30):
            continue
        wsum = sum(FEATURES[c] for c in dims)
        sq = sum(FEATURES[c] * (float(cur[c]) - float(row[c])) ** 2 for c in dims)
        dist = math.sqrt(sq / wsum)
        sim = round(100.0 * math.exp(-dist / 2.5), 2)
        candidates.append({
            "date": str(df.iloc[i]["date"]), "similarity": sim,
            "distance": round(dist, 4), "dimensions": len(dims),
            "fwi": None if pd.isna(df.iloc[i]["fwi"]) else round(float(df.iloc[i]["fwi"]), 2),
            "cm": None if pd.isna(df.iloc[i]["cm"]) else round(float(df.iloc[i]["cm"]), 2),
            "fri": None if pd.isna(df.iloc[i]["fri"]) else round(float(df.iloc[i]["fri"]), 2),
            "stage": df.iloc[i].get("stage"),
            "btc_price": None if pd.isna(df.iloc[i]["btc_price"]) else round(float(df.iloc[i]["btc_price"]), 2),
            "fwd_7d_pct": None if pd.isna(df.iloc[i].get("fwd_7d_pct")) else round(float(df.iloc[i]["fwd_7d_pct"]), 2),
            "fwd_30d_pct": round(float(fwd30), 2),
            "fwd_90d_pct": None if pd.isna(df.iloc[i].get("fwd_90d_pct")) else round(float(df.iloc[i]["fwd_90d_pct"]), 2),
            "_i": i,
        })
    candidates.sort(key=lambda x: x["similarity"], reverse=True)

    # De-overlap: no two selected matches closer than DEOVERLAP_DAYS.
    chosen_dates: List[pd.Timestamp] = []
    matches: List[Dict[str, Any]] = []
    for c in candidates:
        d = pd.Timestamp(c["date"])
        if any(abs((d - x).days) < DEOVERLAP_DAYS for x in chosen_dates):
            continue
        chosen_dates.append(d)
        i = c.pop("_i")
        c["max_drawdown_90d_pct"] = _max_drawdown(
            df["btc_price"].iloc[i: i + 90].tolist()
        )
        matches.append(c)
        if len(matches) >= TOP_K:
            break

    f30 = [m["fwd_30d_pct"] for m in matches if m["fwd_30d_pct"] is not None]
    f90 = [m["fwd_90d_pct"] for m in matches if m["fwd_90d_pct"] is not None]
    mdd = [m["max_drawdown_90d_pct"] for m in matches if m["max_drawdown_90d_pct"] is not None]
    summary = {
        "candidate_pool": len(candidates),
        "selected_matches": len(matches),
        "avg_fwd_30d_pct": round(sum(f30) / len(f30), 2) if f30 else None,
        "avg_fwd_90d_pct": round(sum(f90) / len(f90), 2) if f90 else None,
        "positive_30d_ratio_pct": round(100 * sum(1 for x in f30 if x > 0) / len(f30), 1) if f30 else None,
        "avg_max_drawdown_90d_pct": round(sum(mdd) / len(mdd), 2) if mdd else None,
    }
    return {
        "status": "OK" if matches else "DATA INSUFFICIENT",
        "model_version": "FWI-2.0.0",
        "as_of": cur_date,
        "current_state": {
            "fwi": None if pd.isna(df.iloc[-1]["fwi"]) else round(float(df.iloc[-1]["fwi"]), 2),
            "cm": None if pd.isna(df.iloc[-1]["cm"]) else round(float(df.iloc[-1]["cm"]), 2),
            "fri": None if pd.isna(df.iloc[-1]["fri"]) else round(float(df.iloc[-1]["fri"]), 2),
            "stage": df.iloc[-1].get("stage"),
            "btc_price": None if pd.isna(df.iloc[-1]["btc_price"]) else round(float(df.iloc[-1]["btc_price"]), 2),
            "available_dimensions": len(cur_avail),
        },
        "method": "过去信息标准化的加权欧氏距离 → 相似度 = 100·exp(−d/2.5)",
        "feature_weights": FEATURES,
        "guards": {
            "standardisation": "expanding past-only z-score (min 60 样本)，clip±3，无未来数据",
            "exclude_recent_days": EXCLUDE_RECENT_DAYS,
            "deoverlap_days": DEOVERLAP_DAYS,
            "min_dimensions": MIN_DIMS,
            "requires_real_fwd_30d": True,
        },
        "summary": summary,
        "matches": matches,
        "disclaimer": (
            "历史相似状态仅供研究对照，不是未来预测，也不代表准确率。"
            "样本为重叠日频窗口且已按 45 天间隔去重，统计显著性有限。"
        ),
    }
