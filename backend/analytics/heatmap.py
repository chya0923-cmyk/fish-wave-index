"""FISH WAVE HEATMAP - asset-level cycle temperature.

Temperature is a transparent heuristic over real Binance 1D closes
(distance to EMA50/SMA200 + 7d change). It is explicitly labelled as a
display heuristic, NOT one of the five FWI model factors.
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import FACTOR_CN  # noqa: E402


def _clip(x: float, lo: float, hi: float) -> float:
    return float(min(max(x, lo), hi))


def compute_heatmap(result: Dict[str, Any], asset_rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    data = result.get("data", {})
    history = data.get("ASSET_HISTORY", {}) or {}
    out: List[Dict[str, Any]] = []
    for a in asset_rows:
        sym = a.get("symbol")
        df = history.get(sym)
        row: Dict[str, Any] = {
            "symbol": sym, "name": a.get("name"), "rank": a.get("rank"),
            "price": a.get("price"), "market_cap": a.get("market_cap"),
            "volume_24h": a.get("volume_24h"),
            "above_ema50": a.get("above_ema50"), "above_sma200": a.get("above_sma200"),
            "history_bars": a.get("history_bars", 0),
            "change_24h_pct": None, "change_7d_pct": None,
            "dist_ema50_pct": None, "dist_sma200_pct": None,
            "temperature": None, "status": "MISSING",
        }
        if isinstance(df, pd.DataFrame) and not df.empty and "close" in df.columns:
            c = df["close"].dropna().astype(float)
            if len(c) >= 8:
                last = float(c.iloc[-1])
                row["change_24h_pct"] = round((last / float(c.iloc[-2]) - 1) * 100, 2) if len(c) >= 2 else None
                row["change_7d_pct"] = round((last / float(c.iloc[-8]) - 1) * 100, 2)
                ema50 = c.ewm(span=50, adjust=False).mean().iloc[-1]
                row["dist_ema50_pct"] = round((last / float(ema50) - 1) * 100, 2) if len(c) >= 50 else None
                if len(c) >= 200:
                    sma200 = c.rolling(200, min_periods=200).mean().iloc[-1]
                    row["dist_sma200_pct"] = round((last / float(sma200) - 1) * 100, 2)
                d50 = row["dist_ema50_pct"] or 0.0
                d200 = row["dist_sma200_pct"] or 0.0
                ch7 = row["change_7d_pct"] or 0.0
                temp = 50 + 1.8 * _clip(d50, -25, 25) + 0.8 * _clip(d200, -50, 50) + 1.2 * _clip(ch7, -30, 30)
                row["temperature"] = round(_clip(temp, 0, 100), 1)
                row["status"] = "OK" if len(c) >= 200 else "PARTIAL"
        out.append(row)

    temps = [r["temperature"] for r in out if r["temperature"] is not None]
    alt = [r["temperature"] for r in out if r["temperature"] is not None and r["symbol"] not in ("BTC", "ETH")]
    btc = next((r["temperature"] for r in out if r["symbol"] == "BTC"), None)
    eth = next((r["temperature"] for r in out if r["symbol"] == "ETH"), None)
    n = len(out) or 1
    a50 = sum(1 for r in out if r["above_ema50"] is True)
    a200 = sum(1 for r in out if r["above_sma200"] is True)
    alt_avg = round(sum(alt) / len(alt), 1) if alt else None
    avg_temp = round(sum(temps) / len(temps), 1) if temps else None
    # Absolute-temperature gate comes FIRST: a gap-based "expansion" reading is
    # misleading when the whole market is frozen (e.g. BTC 0.0, avg 14.8).
    cold_market = ((avg_temp is not None and avg_temp < 30)
                   or (btc is not None and btc < 15))
    if cold_market:
        gap = round(btc - alt_avg, 1) if (btc is not None and alt_avg is not None) else None
        if avg_temp is not None and avg_temp < 20:
            regime = (f"全市场平均温度仅 {avg_temp}（BTC {btc}），整体处于冰冷区间，"
                      "未见扩张信号，山寨的相对强弱不代表广度改善")
        else:
            regime = (f"全市场平均温度 {avg_temp}（BTC {btc}），市场整体偏弱，"
                      "扩张尚无广度支撑")
    elif btc is not None and alt_avg is not None:
        gap = round(btc - alt_avg, 1)
        regime = ("BTC 相对山寨明显偏强，市场扩张尚未扩散到主流山寨" if gap > 12
                  else "山寨温度整体不弱于 BTC，但仅在整体温度回升后才有扩张含义" if gap < -12
                  else "BTC 与山寨温度接近，市场结构相对均衡")
    else:
        gap, regime = None, "样本不足，无法比较 BTC 与山寨温度"
    return {
        "status": "OK" if temps else "DATA INSUFFICIENT",
        "model_version": "FWI-2.0.0",
        "method": "温度 = clip(50 + 1.8·clip(EMA50偏离,±25) + 0.8·clip(SMA200偏离,±50) + 1.2·clip(7日涨跌,±30), 0, 100)",
        "source": "Binance 现货 1D K 线（真实收盘价）；价格/市值/成交量来自 CoinPaprika",
        "summary": {
            "asset_count": len(out),
            "with_reading": len(temps),
            "avg_temperature": avg_temp,
            "btc_temperature": btc, "eth_temperature": eth,
            "alt_avg_temperature": alt_avg, "btc_minus_alt": gap,
            "market_cold": cold_market,
            "above_ema50_pct": round(100 * a50 / n, 1),
            "above_sma200_pct": round(100 * a200 / n, 1),
            "regime_hint": regime,
        },
        "assets": out,
        "limitations": [
            "温度为展示用启发式指标，不是 FWI 五大因子之一，不参与指数计算。",
            "数据不足 200 根 K 线的资产不计算 SMA200 偏离，标记为 PARTIAL；无 K 线标记 MISSING。",
            "TOP-N 名单为当前成分，历史回溯存在幸存者偏差。",
        ],
    }
