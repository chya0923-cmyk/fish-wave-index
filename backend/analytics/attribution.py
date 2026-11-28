"""FISH WAVE ATTRIBUTION - why did FWI move?

Exact decomposition (no subjective wording, no made-up numbers):

    FWI_t = sum_i  w_eff(i,t) * s(i,t),   sum_i w_eff(i,t) = 1

    dFWI = sum_i [ w_eff(i,t)   * s(i,t) - w_eff(i,t-1) * s(i,t-1) ]
         = sum_i [ w_eff(i,t-1) * (s(i,t) - s(i,t-1))        <- score effect
                 + (w_eff(i,t) - w_eff(i,t-1)) * s(i,t) ]     <- weight effect

w_eff renormalises over the factors actually available at each date, which
correctly handles missing factors / dynamic weights (no zero-fill). A residual
is reported against the published FWI value (only float rounding is expected).
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import FACTOR_CN, FACTOR_WEIGHTS  # noqa: E402

KEYS = list(FACTOR_WEIGHTS.keys())


def _effective(row: Dict[str, Any]) -> Dict[str, float]:
    den = sum(FACTOR_WEIGHTS[k] for k in KEYS if row.get(k) is not None)
    if den <= 0:
        return {k: 0.0 for k in KEYS}
    return {k: (FACTOR_WEIGHTS[k] / den if row.get(k) is not None else 0.0) for k in KEYS}


def _contrib(row: Dict[str, Any], eff: Dict[str, float]) -> Dict[str, float]:
    return {k: eff[k] * (row.get(k) or 0.0) for k in KEYS}


def _window(rows: List[Dict[str, Any]], n: int) -> Optional[Dict[str, Any]]:
    if len(rows) <= n:
        return None
    prev, cur = rows[-1 - n], rows[-1]
    if prev.get("fwi") is None or cur.get("fwi") is None:
        return None
    ep, ec = _effective(prev), _effective(cur)
    cp, cc = _contrib(prev, ep), _contrib(cur, ec)
    items: List[Dict[str, Any]] = []
    for k in KEYS:
        s0, s1 = prev.get(k), cur.get(k)
        score_effect = ep[k] * ((s1 or 0.0) - (s0 or 0.0))
        weight_effect = (ec[k] - ep[k]) * (s1 or 0.0)
        items.append({
            "key": k, "name": FACTOR_CN[k],
            "score_prev": round(s0, 2) if s0 is not None else None,
            "score_now": round(s1, 2) if s1 is not None else None,
            "eff_weight_prev": round(ep[k], 4),
            "eff_weight_now": round(ec[k], 4),
            "contribution_prev": round(cp[k], 3),
            "contribution_now": round(cc[k], 3),
            "score_effect": round(score_effect, 3),
            "weight_effect": round(weight_effect, 3),
            "total": round(cc[k] - cp[k], 3),
            "available": s1 is not None,
        })
    computed_delta = sum(x["total"] for x in items)
    published_delta = round(cur["fwi"] - prev["fwi"], 3)
    return {
        "days": n,
        "from": prev["date"], "to": cur["date"],
        "fwi_prev": prev["fwi"], "fwi_now": cur["fwi"],
        "published_delta": published_delta,
        "computed_delta": round(computed_delta, 3),
        "residual": round(published_delta - computed_delta, 3),
        "factors": items,
        "waterfall": [
            {"name": f"起始 {prev['date']}", "value": prev["fwi"], "type": "base"},
            *[{"name": x["name"], "value": x["total"], "type": "delta"} for x in items],
            {"name": f"结束 {cur['date']}", "value": cur["fwi"], "type": "total"},
        ],
    }


def compute_attribution(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    if len(rows) < 2:
        return {"status": "DATA INSUFFICIENT", "reason": "history rows < 2", "windows": {}, "series": []}
    windows: Dict[str, Any] = {}
    for n in (1, 7, 28):
        w = _window(rows, n)
        if w:
            windows[f"{n}d"] = w

    # Daily attribution series (last 120 days) for the stacked chart.
    series: List[Dict[str, Any]] = []
    for i in range(max(1, len(rows) - 120), len(rows)):
        prev, cur = rows[i - 1], rows[i]
        ep, ec = _effective(prev), _effective(cur)
        cp, cc = _contrib(prev, ep), _contrib(cur, ec)
        series.append({
            "date": cur["date"],
            "fwi": cur.get("fwi"),
            **{k: round(cc[k] - cp[k], 3) for k in KEYS},
        })

    d1 = windows.get("1d")
    strongest = max(d1["factors"], key=lambda x: x["total"]) if d1 else None
    weakest = min(d1["factors"], key=lambda x: x["total"]) if d1 else None
    return {
        "status": "OK" if d1 else "WARMING UP",
        "model_version": "FWI-2.0.0",
        "formula_version": "FWI-1.0.0",
        "method": "ΔFWI = Σ [w_eff(t)·s(t) − w_eff(t−1)·s(t−1)]；拆分为分数效应 + 权重效应",
        "windows": windows,
        "series": series,
        "headline": {
            "strongest": {"name": strongest["name"], "value": strongest["total"]} if strongest else None,
            "weakest": {"name": weakest["name"], "value": weakest["total"]} if weakest else None,
            "residual": d1["residual"] if d1 else None,
        },
        "notes": [
            "贡献 = 有效权重 × 因子分数，来自 Python 计算的真实序列，不是主观描述。",
            "因子缺失时按有效权重重新归一化，权重效应单独列出，不把缺失数据填 0 冒充分数。",
            "权重与公式版本自 FWI-1.0.0 起未变化，因此跨版本归因口径一致。",
            "residual 仅来自 FWI 已发布值四舍五入到 2 位小数。",
        ],
    }
