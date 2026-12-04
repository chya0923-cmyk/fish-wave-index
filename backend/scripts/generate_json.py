"""Generate all public JSON artifacts consumed by the React frontend.

FWI 2.0: keeps every 1.0 field, adds the research layer, and PROTECTS history
(already-published daily readings are merged, never overwritten).
No random numbers, no hardcoded scores. Every value comes from computed series.
"""
from __future__ import annotations

import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import pandas as pd

BACKEND_ROOT = Path(__file__).resolve().parents[1]
ROOT = BACKEND_ROOT.parent
sys.path.insert(0, str(BACKEND_ROOT))

from config import (  # noqa: E402
    BRAND_SLOGAN_CN, BRAND_SLOGAN_EN, CYCLE_STAGES, DATA_DIR, FACTOR_CN,
    FACTOR_WEIGHTS, FORMULA_VERSION, MODEL_VERSION, MODEL_VERSION_HISTORY,
    PUBLIC_DATA_DIR, SUB_WEIGHTS, is_excluded_symbol, utc_now_iso,
)
from indicators.normalization import last  # noqa: E402
from engine.cycle_state import classify  # noqa: E402
from analytics import (  # noqa: E402
    compute_quality, compute_attribution, compute_mirror,
    compute_heatmap, compute_events, compute_daily_report,
)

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


def _history_rows(result: Dict[str, Any]) -> List[Dict[str, Any]]:
    fwi = result["fwi"]["series"].dropna()
    if fwi.empty:
        return []
    cm = result["cm"]["series"]
    fri = result["fri"]["series"]
    factor_series = {k: v["series"] for k, v in result["factors"].items()}
    btc = result["data"].get("BTCUSDT", pd.DataFrame())
    close = btc["close"].sort_index() if "close" in btc.columns else pd.Series(dtype=float)

    rows: List[Dict[str, Any]] = []
    for ts, f in fwi.items():
        price = None
        idx = None
        if not close.empty:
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
            "formula_version": FORMULA_VERSION,
        }
        for name, s in factor_series.items():
            row[name] = clean(s.asof(ts)) if s is not None and not s.empty else None
        if not close.empty and price and idx is not None and not pd.isna(idx):
            try:
                pos = close.index.get_loc(idx)
                future = close.iloc[pos + 1:]
                for d in (7, 30, 90):
                    row[f"fwd_{d}d_pct"] = (round((float(future.iloc[d - 1]) / price - 1) * 100, 2)
                                            if len(future) >= d else None)
            except (KeyError, TypeError, ValueError):
                pass
        rows.append(row)
    return rows


def _merge_history(new_rows: List[Dict[str, Any]], existing: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Never overwrite an already-published daily reading.

    Only the last 3 bars may be refreshed (late-arriving data correction).
    Forward outcomes are filled only when previously null. Old rows that are
    no longer produced are retained so history can never shrink.
    """
    if not existing:
        return new_rows
    refresh = {r["date"] for r in new_rows[-3:]}
    old = {r["date"]: r for r in existing}
    merged: List[Dict[str, Any]] = []
    for r in new_rows:
        d = r["date"]
        if d in old and d not in refresh:
            keep = dict(old[d])
            keep.setdefault("formula_version", FORMULA_VERSION)
            for k in ("fwd_7d_pct", "fwd_30d_pct", "fwd_90d_pct"):
                if keep.get(k) is None and r.get(k) is not None:
                    keep[k] = r[k]
            merged.append(keep)
        else:
            merged.append(r)
    new_dates = {r["date"] for r in new_rows}
    merged.extend(r for d, r in old.items() if d not in new_dates)
    merged.sort(key=lambda x: x["date"])
    return merged


def _write_segments(rows: List[Dict[str, Any]]) -> None:
    by_year: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows:
        by_year.setdefault(r["date"][:4], []).append(r)
    index = []
    for year, part in sorted(by_year.items()):
        write_json(PUBLIC_DATA_DIR / "history_segments" / f"{year}.json", {
            "year": year, "count": len(part), "formula_version": FORMULA_VERSION,
            "note": "分段历史，按年只更新变化年份，不全量覆盖。", "rows": part,
        })
        index.append({"year": year, "file": f"history_segments/{year}.json", "count": len(part)})
    write_json(PUBLIC_DATA_DIR / "history_segments" / "index.json", {
        "segments": index, "total_rows": len(rows),
        "note": "前端可按需分段加载；history.json 保留完整合并视图。",
    })


def _aggregate_history(rows: List[Dict[str, Any]], period: str) -> List[Dict[str, Any]]:
    """Real weekly / monthly aggregates from published daily readings."""
    from datetime import date as _date

    def key(d: str) -> str:
        dt = _date.fromisoformat(d)
        if period == "weekly":
            y, w, _ = dt.isocalendar()
            return f"{y}-W{w:02d}"
        return d[:7]

    groups: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows:
        groups.setdefault(key(r["date"]), []).append(r)

    def avg(part: List[Dict[str, Any]], field: str) -> Any:
        vals = [p[field] for p in part if p.get(field) is not None]
        return round(sum(vals) / len(vals), 2) if vals else None

    out = []
    for k, part in sorted(groups.items()):
        out.append({
            "period": k, "start": part[0]["date"], "end": part[-1]["date"],
            "bars": len(part),
            "fwi_open": part[0]["fwi"], "fwi_close": part[-1]["fwi"],
            "fwi_avg": avg(part, "fwi"),
            "cm_avg": avg(part, "cm"), "fri_avg": avg(part, "fri"),
            "btc_close": part[-1].get("btc_price"),
            "stage": part[-1].get("stage"),
            "factors": {fk: avg(part, fk) for fk in FACTOR_WEIGHTS},
            "formula_version": FORMULA_VERSION,
        })
    return out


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

    # ---- history with preservation -------------------------------------
    # Computed BEFORE the factor cards so `change_7d` shares one single
    # calibration with attribution.json: last published bar vs 7 published
    # bars back, not an iloc offset on a sparse raw series.
    hist_path = PUBLIC_DATA_DIR / "history.json"
    existing_rows: List[Dict[str, Any]] = []
    if hist_path.exists():
        try:
            existing_rows = json.loads(hist_path.read_text(encoding="utf-8")).get("rows", [])
        except Exception:  # noqa: BLE001
            existing_rows = []
    rows = _merge_history(_history_rows(result), existing_rows)

    def _published_delta(name: str, days: int) -> Any:
        if len(rows) <= days:
            return None
        cur, prev = rows[-1].get(name), rows[-1 - days].get(name)
        if cur is None or prev is None:
            return None
        return float(cur) - float(prev)

    factor_out: Dict[str, Any] = {}
    for name, f in factors.items():
        s = f["series"].dropna()
        prev7 = _published_delta(name, 7)
        score = rows[-1].get(name) if rows else None
        if score is None and len(s):
            score = float(s.iloc[-1])
        factor_out[name] = {
            "name": FACTOR_CN[name],
            "score": round(float(score), 2) if score is not None else None,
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

    # ---- P0 quality layer -----------------------------------------------
    quality = compute_quality(result, rows, market_raw, generated_at)

    latest: Dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "formula_version": FORMULA_VERSION,
        "as_of": as_of,
        "generated_at": generated_at,
        "brand": {"slogan_cn": BRAND_SLOGAN_CN, "slogan_en": BRAND_SLOGAN_EN},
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
        "fri": {"value": fri["latest"], "status": fri["status"], "weights": fri["weights"],
                "notes": fri.get("notes", {})},
        "factors": factor_out,
        "market": {
            "btc": market_raw.get("btc", {}),
            "eth": market_raw.get("eth", {}),
            "global": market_raw.get("global", {}),
        },
        "status": {
            "model_status": quality["model_status"],
            "model_status_reason": quality["model_status_reason"],
            "data_coverage": quality["data_coverage"],
            "history_status": quality["history_status"],
            "checks_passed": quality["checks_passed"],
            "checks_total": quality["checks_total"],
            "stale_data_days": quality["stale_data_days"],
            "errored_sources": quality["errored_sources"],
        },
    }
    write_json(PUBLIC_DATA_DIR / "latest.json", latest)

    write_json(PUBLIC_DATA_DIR / "history.json", {
        "model_version": MODEL_VERSION,
        "formula_version": FORMULA_VERSION,
        "current_platform_version": MODEL_VERSION,
        "count": len(rows),
        "as_of": as_of,
        "history_preserved": True,
        "note": ("fwd_* 为该日期之后的真实结果（回放/回测用），当日不可得。"
                 "已发布的历史读数采用合并保护，不被后续运行覆盖；核心公式自 1.0.0 未变。"),
        "rows": rows,
    })
    _write_segments(rows)

    weekly_rows = _aggregate_history(rows, "weekly")
    monthly_rows = _aggregate_history(rows, "monthly")
    for pname, prows in (("weekly", weekly_rows), ("monthly", monthly_rows)):
        write_json(PUBLIC_DATA_DIR / f"history_{pname}.json", {
            "model_version": MODEL_VERSION, "formula_version": FORMULA_VERSION,
            "period": pname, "count": len(prows),
            "note": "由已发布日线读数聚合的真实周线/月线，非独立重算，也不覆盖历史日线。",
            "rows": prows,
        })

    write_json(PUBLIC_DATA_DIR / "market.json", {
        "model_version": MODEL_VERSION,
        "collected_at": market_raw.get("collected_at"),
        "btc": market_raw.get("btc", {}),
        "eth": market_raw.get("eth", {}),
        "global": market_raw.get("global", {}),
        "cross_check": market_raw.get("cross_check", []),
        "universe_source": market_raw.get("universe_source"),
        "metadata_stale": bool(market_raw.get("metadata_stale")),
        "universe_stale": market_raw.get("universe_stale"),
        "global_stale": market_raw.get("global_stale"),
        "eligibility_note": market_raw.get("eligibility_note"),
    })

    write_json(PUBLIC_DATA_DIR / "factors.json", {
        "model_version": MODEL_VERSION,
        "formula_version": FORMULA_VERSION,
        "as_of": as_of,
        "weights": FACTOR_WEIGHTS,
        "factors": factor_out,
    })

    statuses = market_raw.get("source_statuses", [])
    all_series_count = sum(len(f["raw"]) for f in factors.values())
    write_json(PUBLIC_DATA_DIR / "data_status.json", {
        "model_version": MODEL_VERSION,
        "formula_version": FORMULA_VERSION,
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
        "quality": quality,
        "note": "显示实际数据时间，而非定时触发时间。",
    })

    # ---- assets + heatmap ------------------------------------------------
    universe = data.get("UNIVERSE", [])
    # Defense in depth: even a recycled universe file must not leak
    # stablecoins / wrapped assets into breadth or the heatmap.
    universe = [a for a in universe if not is_excluded_symbol(a.get("symbol"))]
    metadata_stale = bool(market_raw.get("metadata_stale"))
    asset_rows = []
    for a in universe:
        sym = a["symbol"]
        hist = data["ASSET_HISTORY"].get(sym, pd.DataFrame())
        above50 = above200 = None
        price = a.get("price")
        price_source = "CoinPaprika" if price is not None else None
        price_stale = metadata_stale
        change_30d = a.get("change_30d")
        change_30d_source = "CoinPaprika"
        volume_24h = a.get("volume_24h")
        if not hist.empty and "close" in hist.columns:
            c = hist["close"].dropna()
            if len(c):
                # Latest Binance daily close always wins over a cached metadata
                # price — never mix a stale quote with fresh spot data.
                price = float(c.iloc[-1])
                price_source = "Binance"
                price_stale = False
            if len(c) > 50:
                above50 = bool(c.iloc[-1] > c.ewm(span=50, adjust=False).mean().iloc[-1])
            if len(c) > 150:
                above200 = bool(c.iloc[-1] > c.rolling(200, min_periods=150).mean().iloc[-1])
            if len(c) > 30:
                # Recompute 30d change from real closes instead of trusting a
                # possibly stale CoinPaprika metadata field.
                change_30d = round((float(c.iloc[-1]) / float(c.iloc[-31]) - 1) * 100, 2)
                change_30d_source = "Binance"
            if not volume_24h and "quote_volume" in hist.columns:
                volume_24h = float(hist["quote_volume"].dropna().iloc[-1])
        asset_rows.append({
            "symbol": sym, "name": a.get("name"), "rank": a.get("rank"),
            "price": price, "market_cap": a.get("market_cap"),
            "volume_24h": volume_24h, "change_30d": change_30d,
            "above_ema50": above50, "above_sma200": above200,
            "history_bars": len(hist),
            "price_source": price_source,
            "price_stale": price_stale,
            "change_30d_source": change_30d_source,
            "market_cap_stale": metadata_stale,
            "market_cap_as_of": a.get("last_updated"),
        })
    write_json(PUBLIC_DATA_DIR / "assets.json", {
        "as_of": as_of,
        "universe": "TOP-20 current constituents, stablecoins/wrapped/leveraged excluded",
        "survivorship_bias": True,
        "metadata_stale": metadata_stale,
        "metadata_note": ("metadata_stale=true 表示市值/排名来自缓存，价格与涨跌幅已改用最新 Binance 收盘，"
                          "不与过期元数据静默混算。" if metadata_stale else
                          "价格、市值与排名均来自本次实时抓取。"),
        "assets": asset_rows,
    })

    # ---- 2.0 research layer ---------------------------------------------
    attribution = compute_attribution(rows)
    mirror = compute_mirror(rows)
    heatmap = compute_heatmap(result, asset_rows)
    events = compute_events(rows)
    report = compute_daily_report(latest, attribution, quality, rows)

    write_json(PUBLIC_DATA_DIR / "attribution.json", attribution)
    write_json(PUBLIC_DATA_DIR / "mirror.json", mirror)
    write_json(PUBLIC_DATA_DIR / "heatmap.json", heatmap)
    write_json(PUBLIC_DATA_DIR / "events.json", events)
    write_json(PUBLIC_DATA_DIR / "report.json", report)

    write_json(PUBLIC_DATA_DIR / "model_versions.json", {
        "current_model_version": MODEL_VERSION,
        "current_formula_version": FORMULA_VERSION,
        "history": MODEL_VERSION_HISTORY,
        "policy": "公式未变则不重算历史；任何公式变更必须新增版本记录并说明是否重述历史。",
    })
    write_json(PUBLIC_DATA_DIR / "methodology.json", {
        "model_version": MODEL_VERSION,
        "formula_version": FORMULA_VERSION,
        "brand": {"name": "FISH WAVE INDEX / 鱼波周期指数 / FWI",
                  "slogan_cn": BRAND_SLOGAN_CN, "slogan_en": BRAND_SLOGAN_EN},
        "purpose": "独立的加密货币市场周期研究系统：识别市场所处状态，不预测价格。",
        "fwi_formula": "FWI = 0.25·T + 0.20·B + 0.20·S + 0.15·L + 0.20·V",
        "cm_formula": "CM = tanh(0.60·Z(28日 FWI 变化) + 0.40·Z(28日 趋势变化)) × 100，范围 −100…+100",
        "fri_formula": "FRI = 0.40·L + 0.25·R + 0.20·D + 0.15·Q（L 杠杆拥挤 / R 波动异常 / D 回撤压力 / Q 流动性代理）",
        "factor_weights": FACTOR_WEIGHTS,
        "sub_weights": SUB_WEIGHTS,
        "stages": [{"range": [lo, hi], "cn": cn, "en": en} for lo, hi, cn, en in CYCLE_STAGES],
        "normalisation": "过去 3 年（1095 天）滚动历史百分位，缩尾 1%/99%，仅使用 t 时点及之前的数据，无未来数据泄漏。",
        "missing_data": "子指标缺失不填 0：按有效权重重新归一化，降低 coverage；因子不足时显示非完整模型。",
        "publish_conditions": ["至少 4 个因子有效", "有效因子权重覆盖率 ≥ 80%",
                               "BTC 核心行情有效", "时间戳一致性检查通过"],
        "status_dimensions": {
            "MODEL_STATUS": "NORMAL / WARMING UP / DATA INSUFFICIENT / API ERROR / STALE DATA",
            "DATA_COVERAGE": "Σ(因子权重 × 子指标覆盖率)，FULL / PARTIAL / LOW",
            "HISTORY_STATUS": "滚动历史窗口是否完成 3 年预热",
        },
        "data_sources": ["Binance 现货与合约公开 REST", "Bybit v5 公开行情（交叉验证）",
                         "OKX v5 公开行情（交叉验证 / 地域封锁回退）",
                         "CoinPaprika 免费接口（总市值 / TOP-N）", "Alternative.me 恐惧贪婪指数"],
        "backtest": "时间顺序训练/验证/样本外切分 + 5 折 walk-forward；重叠窗口仅作描述性统计。",
        "limitations": [
            "免费接口不提供 TOTAL3、MVRV/NUPL、ETF 净流量，使用明确标注的公开代理指标。",
            "Binance OI 历史仅约 30 天；CoinPaprika 免费历史约 90 天，指数历史覆盖起点如实显示。",
            "TOP-N 采用当前成分回溯，存在幸存者偏差。",
            "CVD 为单一交易所主动买卖量代理，不代表全市场真实资金流。",
            "周期阶段只描述状态，不构成买卖信号；不宣称能预测牛熊顶底。",
        ],
        "version_history": MODEL_VERSION_HISTORY,
    })

    # ---- snapshots (idempotent: only current day/week/month is written) ---
    if as_of_ts is not None:
        for key, folder, label in (
            ("daily", "daily", as_of_ts.strftime("%Y-%m-%d")),
            ("weekly", "weekly", f"{as_of_ts.isocalendar().year}-W{as_of_ts.isocalendar().week:02d}"),
            ("monthly", "monthly", as_of_ts.strftime("%Y-%m")),
        ):
            snap = dict(latest)
            snap["snapshot_type"] = key
            snap["snapshot_id"] = label
            if key == "weekly":
                snap["aggregate"] = next((r for r in weekly_rows if r["period"] == label), None)
            elif key == "monthly":
                snap["aggregate"] = next((r for r in monthly_rows if r["period"] == label), None)
            write_json(PUBLIC_DATA_DIR / "snapshots" / folder / f"{label}.json", snap)

    return latest


if __name__ == "__main__":
    from calculate_index import calculate
    generate_all(calculate())
    print("JSON artifacts generated in", PUBLIC_DATA_DIR)
