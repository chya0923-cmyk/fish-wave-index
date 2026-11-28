"""FISH WAVE DAILY REPORT - generated purely from computed data.

No LLM, no invented market commentary. Every number below is read from the
Python index engine / attribution / quality layer. Missing values become —.
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import BRAND_SLOGAN_CN, FACTOR_CN  # noqa: E402

KEYS = list(FACTOR_CN.keys())


def _n(v: Any, digits: int = 2) -> str:
    return "—" if v is None else f"{float(v):.{digits}f}"


def _signed(v: Any, digits: int = 2) -> str:
    if v is None:
        return "—"
    f = float(v)
    return f"{'+' if f > 0 else ''}{f:.{digits}f}"


def compute_daily_report(
    latest: Dict[str, Any],
    attribution: Dict[str, Any],
    quality: Dict[str, Any],
    rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    fwi, cm, fri = latest["fwi"], latest["cm"], latest["fri"]
    factors = latest["factors"]
    date = str(latest.get("as_of", ""))[:10]
    stage = fwi.get("stage", {}).get("cn", "—")
    d1 = (attribution.get("windows") or {}).get("1d")
    prev = rows[-2] if len(rows) >= 2 else None

    # 1-4 headline
    head = (
        f"当前市场处于「{stage}」，鱼波周期温度 FWI {_n(fwi.get('value'))}。"
        f"较前一日 {_signed(fwi.get('change_24h'))}，近 7 天 {_signed(fwi.get('change_7d'))}；"
        f"周期动能 CM {_n(cm.get('value'))}，风险指数 FRI {_n(fri.get('value'))}。"
    )
    # 5 factor readings + 7d changes
    factor_lines = []
    for k in KEYS:
        f = factors.get(k, {})
        factor_lines.append(f"{FACTOR_CN[k]} {_n(f.get('score'))}（7日 {_signed(f.get('change_7d'))}）")
    # 6-7 strongest / weakest by attribution
    if d1:
        ranked = sorted(d1["factors"], key=lambda x: x["total"], reverse=True)
        s, w = ranked[0], ranked[-1]
        sw_line = (f"按当日归因，贡献最大的是{s['name']}（{_signed(s['total'])}），"
                   f"拖累最大的是{w['name']}（{_signed(w['total'])}）。")
        changes = "；".join(f"{x['name']} {_signed(x['total'])}" for x in d1["factors"])
        change_line = f"今日 FWI 变化 {_signed(d1['published_delta'])}，逐因子分解：{changes}。"
    else:
        sw_line = "归因样本不足，暂不给出因子强弱排序。"
        change_line = "昨日对比数据不足。"

    # 9 risks
    fri_v = fri.get("value")
    risks: List[str] = []
    if fri_v is not None and fri_v >= 60:
        risks.append(f"FRI {_n(fri_v)} 处于偏高区间，杠杆拥挤与波动率需要留意")
    elif fri_v is not None and fri_v < 30:
        risks.append(f"FRI {_n(fri_v)} 偏低，但低风险读数不等于上涨信号")
    else:
        risks.append(f"FRI {_n(fri_v)} 处于中性区间")
    low_cov = [FACTOR_CN[k] for k, v in quality["data_coverage"]["per_factor"].items()
               if v["coverage"] < 0.7]
    if low_cov:
        risks.append("、".join(low_cov) + "子指标覆盖率偏低，读数需谨慎")
    if prev and prev.get("fwi") is not None and fwi.get("value") is not None:
        risks.append(f"前一日 FWI {_n(prev.get('fwi'))}，当前 {_n(fwi.get('value'))}")
    # 10 data quality
    q = quality
    dq = (
        f"MODEL_STATUS {q['model_status']}；数据覆盖 {_n(q['data_coverage']['ratio'] * 100, 0)}%"
        f"（{q['data_coverage']['level']}）；历史 {q['history_status']['history_days']} 天 / "
        f"需 {q['history_status']['required_days']} 天，HISTORY_STATUS {q['history_status']['status']}。"
    )
    src = latest.get("market", {}).get("btc", {}).get("source") or "—"
    dq += f" BTC 行情来源：{src}。"
    if q.get("errored_sources"):
        dq += " 当前有数据源告警：" + "、".join(q["errored_sources"]) + "（已按规则保留上次有效数据/标注来源）。"

    full = "\n".join([
        f"# 鱼波每日市场报告 · {date}",
        "",
        "## 市场周期",
        head,
        "",
        "## 五大因子",
        " ／ ".join(factor_lines),
        "",
        "## 归因与变化",
        sw_line,
        change_line,
        "",
        "## 值得关注的风险",
        "；".join(risks) + "。",
        "",
        "## 数据质量",
        dq,
        "",
        f"模型 {latest.get('model_version')}（公式 {latest.get('formula_version', 'FWI-1.0.0')} 未变）。",
        "本报告由 Python 依据实际计算数据生成，不含价格预测，不构成投资建议。",
        "周期阶段只描述状态，不判断必然涨跌。",
    ])

    short = "\n".join([
        f"鱼波周期指数 · {date}",
        f"FWI {_n(fwi.get('value'))}｜{stage}",
        f"CM {_n(cm.get('value'))}｜FRI {_n(fri.get('value'))}",
        "五因子：" + " / ".join(f"{FACTOR_CN[k]} {_n(factors.get(k, {}).get('score'), 1)}" for k in KEYS),
        (f"最强 {d1['factors'][0]['name'] if d1 else '—'}" if not d1 else
         f"最强 {max(d1['factors'], key=lambda x: x['total'])['name']}｜"
         f"最弱 {min(d1['factors'], key=lambda x: x['total'])['name']}"),
        BRAND_SLOGAN_CN,
    ])

    return {
        "date": date,
        "model_version": latest.get("model_version"),
        "formula_version": latest.get("formula_version", "FWI-1.0.0"),
        "generated_from": "Python 计算引擎（latest.json / history.json / attribution / data_status）",
        "full_report": full,
        "short_report": short,
        "headline": {"stage": stage, "fwi": fwi.get("value"),
                     "cm": cm.get("value"), "fri": fri.get("value")},
        "disclaimer": "自动生成，无 AI 编造行情；缺失数据一律显示 —，不填充。",
    }
