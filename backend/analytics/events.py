"""Verified historical market events.

Every date below was cross-checked against public market-history references
(Datawallet, PANews, 火星财经, BitcoinYears, MEXC price timeline). Events dated
before the FWI index history start are kept for context but explicitly marked
as having NO index reading - we never invent an FWI value for them.
"""
from __future__ import annotations

from typing import Any, Dict, List

# (date, cn title, category, description, verification source)
EVENTS: List[Dict[str, str]] = [
    {"date": "2020-03-12", "title": "疫情黑色星期四", "category": "CRASH",
     "description": "COVID-19 引发全球市场熔断，BTC 两日内接近腰斩，链上清算与 DEX 拥堵叠加。",
     "source": "Datawallet《10 Biggest Crypto Crashes》/ PANews / BitcoinYears（多来源一致：2020-03-12）"},
    {"date": "2021-04-14", "title": "2021 首轮牛市阶段高点", "category": "PEAK",
     "description": "BTC 升至约 $64,800 的阶段高位。",
     "source": "Datawallet / BitcoinYears（约 $64,800 · 2021 年 4 月中）"},
    {"date": "2021-05-19", "title": "中国监管风暴 / 5·19 暴跌", "category": "CRASH",
     "description": "监管表态叠加杠杆强平，BTC 单日约 -30%，约 90 亿美元头寸被清算。",
     "source": "Datawallet / PANews（2021-05-19 单日约 -30%）"},
    {"date": "2021-11-10", "title": "上轮周期顶部", "category": "PEAK",
     "description": "BTC 盘中约 $68,790 创当时历史新高（11-08 收盘约 $67,567）。",
     "source": "MEXC BTC 价格时间线 / BitcoinYears"},
    {"date": "2022-05-08", "title": "Luna / UST 脱锚起点", "category": "CRASH",
     "description": "5 月 7—13 日 UST 两次脱锚并进入死亡螺旋，5/13 交易所下架、Terra 链暂停，生态市值逾 400 亿美元蒸发。",
     "source": "PANews《写在 Terra 暴雷一年后》/ 火星财经 2022 年度回顾（5/8 开始脱锚、5/13 下架）"},
    {"date": "2022-11-11", "title": "FTX 申请破产", "category": "CRASH",
     "description": "11/2 Alameda 资产负债表被披露，11/9 币安放弃收购，11/11 FTX 提交破产申请。",
     "source": "PANews / 火星财经 2022 年度回顾（明确记载 2022-11-11 提交破产申请）"},
    {"date": "2024-01-10", "title": "美国现货 BTC ETF 获批", "category": "EVENT",
     "description": "SEC 批准 11 只现货比特币 ETF，传统资金通道打开。",
     "source": "MEXC BTC 价格时间线（2024-01-10）"},
    {"date": "2024-03-14", "title": "减半前历史新高", "category": "PEAK",
     "description": "BTC 约 $73,750，首次在减半之前创历史新高。",
     "source": "MEXC BTC 价格时间线（2024-03-14）"},
    {"date": "2024-04-20", "title": "BTC 第四次减半", "category": "EVENT",
     "description": "区块 840,000，区块奖励降至 3.125 BTC。",
     "source": "MEXC BTC 价格时间线（区块 840,000 · 2024-04-20）"},
    {"date": "2024-08-05", "title": "日元套息交易平仓", "category": "CRASH",
     "description": "全球风险资产共振去杠杆，BTC 约 -30%。",
     "source": "BitcoinYears《Every Bitcoin crash》（2024-08-05 · 约 -30%）"},
    {"date": "2024-12-05", "title": "BTC 首次突破 $100,000", "category": "EVENT",
     "description": "BTC 首次站上十万美元关口。",
     "source": "MEXC BTC 价格时间线（2024-12-05）"},
    {"date": "2025-10-06", "title": "本轮周期高点", "category": "PEAK",
     "description": "BTC 盘中约 $126,198 的阶段高点。",
     "source": "MEXC BTC 价格时间线 / BitcoinYears（2025-10-06）"},
    {"date": "2025-10-10", "title": "史上最大规模清算", "category": "CRASH",
     "description": "单日约 -15%，出现加密市场历史级别的大规模强制平仓。",
     "source": "BitcoinYears《Every Bitcoin crash》（2025-10-10）"},
    {"date": "2026-06-30", "title": "本轮深度回撤", "category": "CRASH",
     "description": "自 2025 年 10 月高点以来约 -54% 的深度回撤阶段。",
     "source": "MEXC BTC 价格时间线 / BitcoinYears（2026-06-30 收于约 $58,558）"},
]

FACTOR_KEYS = ["trend", "breadth", "spot_flow", "leverage", "valuation"]


def _max_drawdown(prices: List[float]) -> float | None:
    clean = [p for p in prices if p and p > 0]
    if len(clean) < 5:
        return None
    peak, mdd = clean[0], 0.0
    for p in clean:
        peak = max(peak, p)
        mdd = min(mdd, p / peak - 1.0)
    return round(mdd * 100, 2)


def compute_events(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    by_date = {r["date"]: r for r in rows}
    all_dates = [r["date"] for r in rows]
    start, end = (all_dates[0], all_dates[-1]) if all_dates else (None, None)
    out: List[Dict[str, Any]] = []
    for ev in EVENTS:
        d = ev["date"]
        in_range = bool(start and end and start <= d <= end)
        item: Dict[str, Any] = {
            **ev,
            "in_index_history": in_range,
            "nearest_date": None, "fwi": None, "cm": None, "fri": None,
            "stage": None, "btc_price": None, "factors": None,
            "fwd_7d_pct": None, "fwd_30d_pct": None, "fwd_90d_pct": None,
            "max_drawdown_90d_pct": None,
            "note": "该事件早于鱼波指数历史覆盖起点，无 FWI 读数（不编造历史指数）。" if not in_range else None,
        }
        if in_range:
            # nearest trading day at or before the event date (no look-ahead)
            candidates = [x for x in all_dates if x <= d]
            pick = candidates[-1] if candidates else all_dates[0]
            r = by_date[pick]
            item.update({
                "nearest_date": pick,
                "fwi": r.get("fwi"), "cm": r.get("cm"), "fri": r.get("fri"),
                "stage": r.get("stage"), "btc_price": r.get("btc_price"),
                "factors": {k: r.get(k) for k in FACTOR_KEYS},
                "fwd_7d_pct": r.get("fwd_7d_pct"),
                "fwd_30d_pct": r.get("fwd_30d_pct"),
                "fwd_90d_pct": r.get("fwd_90d_pct"),
                "note": f"取事件日之前最近交易日 {pick} 的已保存读数；未来收益为事后结果。",
            })
            idx = all_dates.index(pick)
            item["max_drawdown_90d_pct"] = _max_drawdown(
                [rows[j].get("btc_price") for j in range(idx, min(idx + 90, len(rows)))]
            )
        out.append(item)
    return {
        "count": len(out),
        "index_history_start": start,
        "index_history_end": end,
        "events": out,
        "disclaimer": "事件日期经公开资料核实；覆盖起点之前的事件保留作市场背景，但不显示鱼波读数。",
        "sources": ["Datawallet", "PANews", "火星财经", "BitcoinYears", "MEXC BTC price timeline"],
    }
