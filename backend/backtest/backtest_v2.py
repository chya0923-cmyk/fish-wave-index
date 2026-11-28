"""FWI 2.0 backtest extension: bucket analysis, CM turns, walk-forward OOS.

It RUNS the 1.0 backtest first (so every v1 field is preserved) and then adds
2.0 research fields to the same backtest.json. No formula was tuned to make
returns look better; the FWI staged strategy rule is unchanged from 1.0.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backtest.backtest import run_backtest as run_v1, _load_rows  # noqa: E402
from backtest.metrics import performance  # noqa: E402
from config import MODEL_VERSION, PUBLIC_DATA_DIR  # noqa: E402

HORIZONS = (7, 30, 90)


def _stats(values: List[float]) -> Dict[str, Any]:
    return performance(values)


def _exposure(fwi: Any) -> float:
    if fwi is None:
        return 0.0
    f = float(fwi)
    return 1.0 if f >= 60 else (0.5 if f >= 40 else 0.0)


def compute_v2(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    if len(rows) < 100:
        return {"status": "DATA INSUFFICIENT", "reason": "history rows < 100", "rows": len(rows)}

    fwi_buckets = {
        "0-20 冰封": (0, 20), "20-40 蓄势": (20, 40), "40-60 修复": (40, 60),
        "60-80 扩张": (60, 80), "80-100 过热": (80, 101),
    }
    fri_buckets = {"FRI<30 低风险": (-1, 30), "FRI 30-60": (30, 60), "FRI>60 高风险": (60, 101)}
    fwi_out: Dict[str, Dict[int, List[float]]] = defaultdict(lambda: defaultdict(list))
    fri_out: Dict[str, Dict[int, List[float]]] = defaultdict(lambda: defaultdict(list))
    cm_turn: Dict[str, Dict[str, List[float]]] = {
        "negative_to_positive": defaultdict(list),
        "positive_to_negative": defaultdict(list),
    }

    for i, r in enumerate(rows):
        f = r.get("fwi")
        fri = r.get("fri")
        for h in HORIZONS:
            fwd = r.get(f"fwd_{h}d_pct")
            if fwd is None:
                continue
            ret = float(fwd) / 100.0
            if f is not None:
                for label, (lo, hi) in fwi_buckets.items():
                    if lo <= float(f) < hi:
                        fwi_out[label][h].append(ret)
                        break
            if fri is not None:
                for label, (lo, hi) in fri_buckets.items():
                    if lo <= float(fri) < hi:
                        fri_out[label][h].append(ret)
                        break
            # CM sign turn (uses cm at t and t-1, both available at time t)
            cm, cm_prev = r.get("cm"), rows[i - 1].get("cm") if i > 0 else None
            if cm is not None and cm_prev is not None:
                if cm_prev <= 0 < cm:
                    cm_turn["negative_to_positive"][h].append(ret)
                elif cm_prev >= 0 > cm:
                    cm_turn["positive_to_negative"][h].append(ret)

    def pack(d: Dict[str, Dict[int, List[float]]]) -> Dict[str, Any]:
        return {label: {f"{h}d": _stats(vals.get(h, [])) for h in HORIZONS}
                for label, vals in d.items()}

    # Walk-forward: chronological, expanding-train / forward-test folds.
    # The staged rule is parameter-free, so this is a stability check across
    # successive out-of-sample segments, NOT parameter fitting.
    n = len(rows)
    folds = 5
    fold_size = max(30, n // (folds + 1))
    wf: List[Dict[str, Any]] = []
    for k in range(folds):
        test_start = n - (folds - k) * fold_size
        test_end = test_start + fold_size
        if test_start <= 0 or test_end > n:
            continue
        train, test = rows[:test_start], rows[test_start:test_end]
        if not test:
            continue
        strat, bh = [], []
        for r in test:
            fwd = r.get("fwd_30d_pct")
            if fwd is None:
                continue
            ret = float(fwd) / 100.0
            bh.append(ret)
            strat.append(ret * _exposure(r.get("fwi")))
        wf.append({
            "fold": k + 1,
            "train": f"{train[0]['date']} → {train[-1]['date']} ({len(train)} 行)",
            "test": f"{test[0]['date']} → {test[-1]['date']} ({len(test)} 行)",
            "fwi_strategy_30d": _stats(strat),
            "btc_buy_hold_30d": _stats(bh),
        })

    oos_start = int(n * 0.8)
    oos_rows = rows[oos_start:]
    oos_strat, oos_bh = [], []
    for r in oos_rows:
        fwd = r.get("fwd_30d_pct")
        if fwd is None:
            continue
        ret = float(fwd) / 100.0
        oos_bh.append(ret)
        oos_strat.append(ret * _exposure(r.get("fwi")))

    return {
        "status": "OK",
        "backtest_version": "2.0",
        "by_fwi_bucket": pack(fwi_out),
        "by_fri_bucket": pack(fri_out),
        "cm_turn": {
            "negative_to_positive": {f"{h}d": _stats(cm_turn["negative_to_positive"].get(h, [])) for h in HORIZONS},
            "positive_to_negative": {f"{h}d": _stats(cm_turn["positive_to_negative"].get(h, [])) for h in HORIZONS},
            "note": "CM 由负转正 / 由正转负的次日状态，仅使用 t 时点已知信息。",
        },
        "walk_forward": {
            "method": "按时间顺序 5 折扩展训练 / 前向测试；FWI 分阶段仓位规则为固定规则（无参数拟合），用于检验跨时段稳定性。",
            "folds": wf,
        },
        "oos": {
            "start": oos_rows[0]["date"] if oos_rows else None,
            "end": oos_rows[-1]["date"] if oos_rows else None,
            "rows": len(oos_rows),
            "fwi_strategy_30d": _stats(oos_strat),
            "btc_buy_hold_30d": _stats(oos_bh),
        },
        "sample_overlap": {
            "overlapping_windows": True,
            "total_rows": n,
            "approx_independent_30d_samples": round(n / 30),
            "note": "7/30/90 日收益窗口高度重叠，样本并非独立，统计显著性有限；不夸大任何收益差异。",
        },
        "limitations": [
            "回测使用单一固定规则，未做参数优化，避免过拟合；也不得为美化曲线而修改指数公式。",
            "BTC 价格来自 Binance 现货 1D 收盘；免费数据历史起点之前的状态不可验证。",
            "TOP-N 历史成分为当前名单回溯，存在幸存者偏差。",
            "不含交易成本、滑点与资金费率，结果仅作描述性研究。",
            "本回测不构成对鱼波预测准确率的证明。",
        ],
    }


def run() -> Dict[str, Any]:
    base = run_v1()                      # preserves every 1.0 field
    rows = _load_rows()
    v2 = compute_v2(rows)
    result = {**base, **v2, "model_version": MODEL_VERSION}
    result["disclaimer"] = (
        "重叠窗口描述性统计，不构成收益承诺或预测准确率。"
        "FWI 2.0 未修改指数公式，历史读数未重算。"
    )
    out = PUBLIC_DATA_DIR / "backtest.json"
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


if __name__ == "__main__":
    r = run()
    print(json.dumps({
        "status": r.get("status"), "sample_size": r.get("sample_size"),
        "backtest_version": r.get("backtest_version"),
        "walk_forward_folds": len(r.get("walk_forward", {}).get("folds", [])),
        "oos_fwi_30d": r.get("oos", {}).get("fwi_strategy_30d", {}).get("mean_return_pct"),
        "oos_bh_30d": r.get("oos", {}).get("btc_buy_hold_30d", {}).get("mean_return_pct"),
    }, ensure_ascii=False, indent=2))
