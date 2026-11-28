"""Cycle stage classification with direction (score alone is not a signal)."""
from __future__ import annotations

from typing import Any, Dict, Optional

import pandas as pd

from config import CYCLE_STAGES


def classify(score: Optional[float]) -> Dict[str, Any]:
    if score is None:
        return {"code": "UNKNOWN", "cn": "数据不足", "en": "DATA INSUFFICIENT"}
    for lo, hi, cn, en in CYCLE_STAGES:
        if lo <= score < hi:
            return {"code": en, "cn": cn, "en": en, "range": [lo, hi]}
    return {"code": "OVERHEAT", "cn": "过热期", "en": "OVERHEAT", "range": [80, 100]}


def direction(fwi_series: pd.Series, cm: Optional[float]) -> Dict[str, Any]:
    s = fwi_series.dropna()
    if len(s) < 29:
        return {"code": "FLAT", "cn": "方向待确认", "en": "PENDING"}
    change28 = float(s.iloc[-1] - s.iloc[-29])
    if cm is not None and abs(cm) > 35:
        code = "UP" if cm > 0 else "DOWN"
    elif change28 > 2.0:
        code = "UP"
    elif change28 < -2.0:
        code = "DOWN"
    else:
        code = "FLAT"
    labels = {"UP": ("向上", "RISING"), "DOWN": ("向下", "FALLING"), "FLAT": ("横盘", "SIDEWAYS")}
    cn, en = labels[code]
    return {"code": code, "cn": cn, "en": en, "change_28d": round(change28, 2)}


def assess(fwi: Dict[str, Any], cm: Dict[str, Any]) -> Dict[str, Any]:
    stage = classify(fwi.get("latest"))
    direction_info = direction(fwi.get("series", pd.Series(dtype=float)), cm.get("latest"))
    return {
        "stage": stage,
        "direction": direction_info,
        "warning": (
            "周期阶段仅描述市场状态，不构成价格预测。"
            "Stage describes current regime; it is NOT a price forecast."
        ),
    }
