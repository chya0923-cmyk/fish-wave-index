"""Basic historical backtest with chronological train / validation / OOS split.

Signals use only information available at time t. Forward returns are outcomes.
No claim of predictive accuracy is made unless OOS results are computed.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import DATA_DIR, MODEL_VERSION, PUBLIC_DATA_DIR  # noqa: E402
from backtest.metrics import performance, mfe_mae  # noqa: E402

STAGES = ["FROZEN", "ACCUMULATION", "RECOVERY", "EXPANSION", "OVERHEAT"]


def _load_rows() -> List[Dict[str, Any]]:
    p = PUBLIC_DATA_DIR / "history.json"
    if not p.exists():
        return []
    return json.loads(p.read_text(encoding="utf-8")).get("rows", [])


def _fng_map() -> Dict[str, float]:
    # NOTE: use config.DATA_DIR (repo_root/data/raw). The old
    # ROOT/"data"/"raw" resolved to backend/data/raw, which does not exist,
    # so every fear_greed45 bucket silently ended up with count=0.
    p = DATA_DIR / "fear_greed.csv"
    if not p.exists():
        return {}
    import pandas as pd
    try:
        df = pd.read_csv(p)
    except Exception:  # noqa: BLE001
        return {}
    if "timestamp" not in df.columns or "value" not in df.columns:
        return {}
    ts = pd.to_datetime(df["timestamp"], utc=True, errors="coerce")
    val = pd.to_numeric(df["value"], errors="coerce")
    out: Dict[str, float] = {}
    for stamp, v in zip(ts, val):
        if pd.isna(stamp) or pd.isna(v):
            continue
        out[stamp.strftime("%Y-%m-%d")] = float(v)
    return out


def _rsi(prices: List[float], period: int = 14) -> List[float | None]:
    out: List[float | None] = [None] * len(prices)
    if len(prices) <= period:
        return out
    gains, losses = [], []
    for i in range(1, period + 1):
        d = prices[i] - prices[i - 1]
        gains.append(max(d, 0)); losses.append(max(-d, 0))
    ag, al = sum(gains) / period, sum(losses) / period
    out[period] = 100.0 if al == 0 else 100 - 100 / (1 + ag / al)
    for i in range(period + 1, len(prices)):
        d = prices[i] - prices[i - 1]
        ag = (ag * (period - 1) + max(d, 0)) / period
        al = (al * (period - 1) + max(-d, 0)) / period
        out[i] = 100.0 if al == 0 else 100 - 100 / (1 + ag / al)
    return out


def run_backtest() -> Dict[str, Any]:
    rows = _load_rows()
    if len(rows) < 30:
        return {"status": "DATA INSUFFICIENT", "reason": "history rows < 30", "rows": len(rows)}

    dates = [r["date"] for r in rows]
    prices = [r.get("btc_price") or 0 for r in rows]
    fng = _fng_map()
    rsi = _rsi([p for p in prices if p > 0])

    n = len(rows)
    split1, split2 = int(n * 0.6), int(n * 0.8)
    splits = {"train": rows[:split1], "validation": rows[split1:split2], "oos": rows[split2:]}

    strategy_returns: Dict[str, List[float]] = {h: [] for h in (7, 30, 90)}
    bench_bh: Dict[str, List[float]] = {h: [] for h in (7, 30, 90)}
    bench_ma: Dict[str, List[float]] = {h: [] for h in (7, 30, 90)}
    bench_rsi: Dict[str, List[float]] = {h: [] for h in (7, 30, 90)}
    bench_fng: Dict[str, List[float]] = {h: [] for h in (7, 30, 90)}
    stage_returns: Dict[str, Dict[int, List[float]]] = defaultdict(lambda: defaultdict(list))

    ma200: List[float | None] = [None] * n
    valid_prices = [p for p in prices if p > 0]
    if len(valid_prices) >= 200:
        ma_vals = [sum(valid_prices[i - 199:i + 1]) / 200 for i in range(199, len(valid_prices))]
        offset = n - len(valid_prices)
        for i, v in enumerate(ma_vals):
            ma200[offset + 199 + i] = v

    rsi_offset = n - len(rsi)
    for i, r in enumerate(rows):
        fwi = r.get("fwi")
        if fwi is None:
            continue
        stage = r.get("stage", "UNKNOWN")
        if fwi >= 60:
            exposure = 1.0
        elif fwi >= 40:
            exposure = 0.5
        else:
            exposure = 0.0
        price = prices[i] if i < len(prices) else 0
        ma = ma200[i] if i < len(ma200) else None
        rsi_v = rsi[i - rsi_offset] if rsi_offset <= i < len(rsi) + rsi_offset else None
        fng_v = fng.get(dates[i])
        for h in (7, 30, 90):
            fwd = r.get(f"fwd_{h}d_pct")
            if fwd is None:
                continue
            ret = fwd / 100.0
            bench_bh[h].append(ret)
            strategy_returns[h].append(ret * exposure)
            stage_returns[stage][h].append(ret)
            if ma is not None:
                bench_ma[h].append(ret if price > ma else 0.0)
            if rsi_v is not None:
                bench_rsi[h].append(ret if rsi_v < 45 else 0.0)
            if fng_v is not None:
                bench_fng[h].append(ret if fng_v < 45 else 0.0)

    horizon_stats: Dict[str, Any] = {}
    for h in (7, 30, 90):
        horizon_stats[f"{h}d"] = {
            "fwi_staged_strategy": performance(strategy_returns[h]),
            "btc_buy_hold": performance(bench_bh[h]),
            "btc_200ma": performance(bench_ma[h]),
            "btc_rsi45": performance(bench_rsi[h]),
            "fear_greed45": performance(bench_fng[h]),
        }

    split_stats: Dict[str, Any] = {}
    for name, part in splits.items():
        split_stats[name] = {
            "start": part[0]["date"] if part else None,
            "end": part[-1]["date"] if part else None,
            "rows": len(part),
            "fwi_30d": performance([(r.get("fwd_30d_pct") or 0) / 100 for r in part if r.get("fwd_30d_pct") is not None]),
        }

    stage_stats = {
        stage: {f"{h}d": performance(stage_returns[stage][h]) for h in (7, 30, 90)}
        for stage in STAGES if stage_returns[stage]
    }

    # MFE / MAE on 30d windows (descriptive)
    mfe_samples = []
    for i in range(0, min(len(rows) - 30, 2000), 30):
        m = mfe_mae(prices, i, 30)
        if m["mfe_pct"] is not None:
            mfe_samples.append(m)

    result = {
        "status": "OK" if len(rows) >= 100 else "PRELIMINARY",
        "model_version": MODEL_VERSION,
        "generated_at": rows[-1]["date"] if rows else None,
        "sample_size": n,
        "disclaimer": (
            "重叠窗口描述性统计，不构成收益承诺或预测准确率。"
            "Overlapping-window descriptive statistics. NOT proof of predictive power."
        ),
        "split": split_stats,
        "horizons": horizon_stats,
        "by_stage": stage_stats,
        "mfe_mae_30d": {
            "avg_mfe_pct": round(sum(x["mfe_pct"] for x in mfe_samples) / len(mfe_samples), 2) if mfe_samples else None,
            "avg_mae_pct": round(sum(x["mae_pct"] for x in mfe_samples) / len(mfe_samples), 2) if mfe_samples else None,
            "samples": len(mfe_samples),
        },
    }
    out = PUBLIC_DATA_DIR / "backtest.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


if __name__ == "__main__":
    r = run_backtest()
    print(json.dumps({
        "status": r["status"], "sample_size": r.get("sample_size"),
        "fwi_30d_oos": r.get("split", {}).get("oos", {}).get("fwi_30d", {}).get("mean_return_pct"),
        "btc_bh_30d": r.get("horizons", {}).get("30d", {}).get("btc_buy_hold", {}).get("mean_return_pct"),
    }, ensure_ascii=False, indent=2))
