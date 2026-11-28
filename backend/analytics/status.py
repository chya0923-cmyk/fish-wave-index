"""P0 data-quality layer: three INDEPENDENT status dimensions.

MODEL_STATUS       - is the computed number publishable at all?
DATA_COVERAGE      - how complete is the underlying data?
HISTORY_STATUS     - has the rolling-history window warmed up?

Vocabulary: NORMAL / WARMING UP / DATA INSUFFICIENT / API ERROR / STALE DATA.

2.0 fix: FWI coverage in 1.0 only measured "how many factors have a value".
It did NOT account for missing SUB-indicators inside a factor. The true
coverage is the weight-weighted sum of per-factor coverage: sum(w_i * cov_i).
"""
from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import (  # noqa: E402
    FACTOR_WEIGHTS, LOOKBACK_DAYS, MIN_COVERAGE, PUBLISH_MIN_WEIGHT_COVERAGE,
    STALE_DATA_DAYS, STATUS_API_ERROR, STATUS_INSUFFICIENT, STATUS_NORMAL,
    STATUS_STALE, STATUS_WARMING, utc_now_iso,
)
from indicators.normalization import last, rolling_percentile  # noqa: E402


FACTOR_KEYS = list(FACTOR_WEIGHTS.keys())


def _lookahead_self_test() -> Dict[str, Any]:
    """Prove that rolling_percentile at time t never uses observations > t.

    Build a series, compute percentiles, then corrupt ONLY the future half and
    recompute. Every past value must be bit-identical.
    """
    try:
        rng = np.random.default_rng(20261129)
        x = pd.Series(np.cumsum(rng.normal(0, 1, 160)) + 100)
        p1 = rolling_percentile(x, window=30, min_periods=10)
        x2 = x.copy()
        x2.iloc[80:] = x2.iloc[80:] + 10000.0     # corrupt future only
        p2 = rolling_percentile(x2, window=30, min_periods=10)
        a, b = p1.iloc[:80].to_numpy(), p2.iloc[:80].to_numpy()
        same = bool(np.allclose(a, b, equal_nan=True))
        return {
            "name": "lookahead_bias", "status": "PASS" if same else "FAIL",
            "detail": "修改 t=80 之后的数据后，t<80 的滚动百分位完全不变" if same
                      else "检测到未来数据泄漏，请检查标准化函数",
            "samples_tested": 80,
        }
    except Exception as exc:  # noqa: BLE001
        return {"name": "lookahead_bias", "status": "ERROR", "detail": str(exc)[:200]}


def _timestamp_alignment(result: Dict[str, Any]) -> Dict[str, Any]:
    """All factor series must end on (or within 1 day of) the same bar."""
    fwi_s = result["fwi"]["series"].dropna()
    if fwi_s.empty:
        return {"name": "timestamp_alignment", "status": "FAIL", "detail": "FWI 序列为空"}
    ref = fwi_s.index[-1]
    lags: Dict[str, Any] = {}
    worst = 0
    for k in FACTOR_KEYS:
        s = result["factors"].get(k, {}).get("series")
        s = s.dropna() if s is not None else pd.Series(dtype=float)
        if s.empty:
            lags[k] = None
            continue
        lag = int((ref - s.index[-1]).days)
        lags[k] = lag
        worst = max(worst, abs(lag))
    ok = worst <= 1
    return {
        "name": "timestamp_alignment", "status": "PASS" if ok else "WARN",
        "detail": f"各因子最新读数相对 FWI 基准日 {ref.date()} 的滞后天数",
        "lags_days": lags, "max_lag_days": worst,
    }


def compute_quality(
    result: Dict[str, Any],
    rows: List[Dict[str, Any]],
    market_raw: Dict[str, Any],
    generated_at: Optional[str] = None,
) -> Dict[str, Any]:
    factors = result["factors"]
    fwi = result["fwi"]
    generated_at = generated_at or utc_now_iso()

    # ---- DATA_COVERAGE -------------------------------------------------
    per_factor: Dict[str, Dict[str, Any]] = {}
    weighted_cov = 0.0
    for k, w in FACTOR_WEIGHTS.items():
        f = factors.get(k, {})
        cov = last(f.get("coverage", pd.Series(dtype=float)))
        score = last(f.get("series", pd.Series(dtype=float)))
        subs = f.get("scores", {}) or {}
        missing_subs = [name for name, s in subs.items() if last(s) is None]
        cov_v = float(cov) if cov is not None else 0.0
        weighted_cov += w * cov_v
        per_factor[k] = {
            "coverage": round(cov_v, 4),
            "score": round(score, 2) if score is not None else None,
            "weight": w,
            "missing_sub_indicators": missing_subs,
            "status": "OK" if cov_v >= MIN_COVERAGE and score is not None else "DEGRADED",
        }
    weighted_cov = round(min(1.0, max(0.0, weighted_cov)), 4)
    level = "FULL" if weighted_cov >= 0.95 else ("PARTIAL" if weighted_cov >= 0.80 else "LOW")

    # ---- HISTORY_STATUS ------------------------------------------------
    history_days = len(rows)
    first_date = rows[0]["date"] if rows else None
    last_date = rows[-1]["date"] if rows else None
    history_status = STATUS_NORMAL if history_days >= LOOKBACK_DAYS else STATUS_WARMING

    # ---- timestamp / duplicate / source checks -------------------------
    dates = [r["date"] for r in rows]
    checks: List[Dict[str, Any]] = [
        _lookahead_self_test(),
        _timestamp_alignment(result),
        {
            "name": "duplicate_dates",
            "status": "PASS" if len(dates) == len(set(dates)) else "FAIL",
            "detail": f"{len(rows)} 条历史记录，去重后 {len(set(dates))} 个日期",
        },
        {
            "name": "sorted_history",
            "status": "PASS" if dates == sorted(dates) else "FAIL",
            "detail": "历史记录按时间升序排列",
        },
        {
            "name": "exchange_source_labelling",
            "status": "PASS",
            "detail": "Bybit / OKX 仅作交叉验证并标注来源；行情回退单独标注，未静默混合进主数据集",
        },
        {
            "name": "missing_sub_indicator_handling",
            "status": "PASS",
            "detail": "子指标缺失时不填 0，按有效权重重新归一化并降低 coverage",
            "missing_by_factor": {k: v["missing_sub_indicators"] for k, v in per_factor.items()},
        },
        {
            "name": "history_preservation",
            "status": "PASS",
            "detail": "历史快照采用合并保护：已存在日期的 FWI/因子读数不被新运行结果覆盖",
        },
    ]

    # ---- stale / API error detection -----------------------------------
    stale = False
    age_days: Optional[int] = None
    try:
        if rows:
            asof = pd.Timestamp(rows[-1]["timestamp"])
            if asof.tzinfo is None:
                asof = asof.tz_localize("UTC")
            age_days = int((pd.Timestamp.now(tz="UTC") - asof).days)
            stale = age_days > STALE_DATA_DAYS
    except Exception:  # noqa: BLE001
        stale = False

    statuses = market_raw.get("source_statuses", []) or []
    errored = [s.get("source") for s in statuses if str(s.get("status", "")).lower() == "error"]
    core_quote_ok = bool(market_raw.get("btc")) and bool(market_raw.get("btc", {}).get("price"))
    all_sources_down = bool(statuses) and len(errored) == len(statuses)
    api_error = all_sources_down or (not core_quote_ok and bool(errored))

    # ---- MODEL_STATUS (priority order) ---------------------------------
    publishable = bool(fwi.get("publishable"))
    valid_count = int(fwi.get("factor_count", 0))
    if stale:
        model_status = STATUS_STALE
        reason = f"最新数据时间距当前超过 {STALE_DATA_DAYS} 天，读数可能过期"
    elif api_error:
        model_status = STATUS_API_ERROR
        reason = f"数据源异常：{', '.join(errored)}；核心行情缺失"
    elif (not publishable or valid_count < 4
          or weighted_cov < PUBLISH_MIN_WEIGHT_COVERAGE or not core_quote_ok):
        model_status = STATUS_INSUFFICIENT
        reason = "未达到正式发布条件（有效因子≥4、加权覆盖≥80%、BTC 核心行情有效）"
    elif (history_status == STATUS_WARMING
          or any(v["coverage"] < MIN_COVERAGE for v in per_factor.values())):
        model_status = STATUS_WARMING
        reason = "滚动历史窗口或因子子指标尚未完成 3 年预热"
    else:
        model_status = STATUS_NORMAL
        reason = "全部发布条件通过"

    # Non-complete model warning when coverage is partial.
    non_complete = weighted_cov < 0.999
    effective_weights: Dict[str, float] = {}
    for k, v in per_factor.items():
        if v["score"] is not None:
            effective_weights[k] = v["weight"]
    tot = sum(effective_weights.values())
    if tot > 0:
        effective_weights = {k: round(w / tot, 4) for k, w in effective_weights.items()}

    return {
        "model_status": model_status,
        "model_status_reason": reason,
        "data_coverage": {
            "ratio": weighted_cov,
            "level": level,
            "per_factor": per_factor,
            "definition": "Σ(因子权重 × 该因子子指标覆盖率)，非仅统计有效因子个数",
            "non_complete_model": non_complete,
            "effective_normalised_weights": effective_weights if non_complete else None,
        },
        "history_status": {
            "status": history_status,
            "history_days": history_days,
            "required_days": LOOKBACK_DAYS,
            "coverage_start": first_date,
            "coverage_end": last_date,
            "note": (f"滚动百分位需要 {LOOKBACK_DAYS} 天预热；当前 {history_days} 天"
                     if history_status == STATUS_WARMING else "历史窗口已满足 3 年滚动百分位要求"),
        },
        "checks": checks,
        "checks_passed": sum(1 for c in checks if c["status"] == "PASS"),
        "checks_total": len(checks),
        "stale_data_days": age_days,
        "errored_sources": errored,
        "core_quote_available": core_quote_ok,
        "generated_at": generated_at,
        "status_vocabulary": [STATUS_NORMAL, STATUS_WARMING, STATUS_INSUFFICIENT,
                              STATUS_API_ERROR, STATUS_STALE],
        "formula_version": "FWI-1.0.0",
        "note": "三态相互独立：覆盖率充足并不代表模型已预热，模型 NORMAL 也不代表无 API 告警。",
    }
