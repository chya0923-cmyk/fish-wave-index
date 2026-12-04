"""FISH WAVE INDEX 2.0 - configuration and shared constants.

FWI 2.0 keeps the 1.0 core formula unchanged (so every historical reading
stays comparable) and adds an analytics / research layer on top.
"""
from __future__ import annotations

import os
from pathlib import Path

# Platform version (2.0 adds research layer). The scoring FORMULA is unchanged.
MODEL_VERSION = "FWI-2.0.0"
# Formula version is deliberately kept at 1.0.0: FWI/CM/FRI maths is identical,
# therefore historical values are NOT recomputed or restated.
FORMULA_VERSION = "FWI-1.0.0"

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "raw"
PUBLIC_DATA_DIR = ROOT / "public" / "data"

# Core universe
CORE_SYMBOLS = ["BTCUSDT", "ETHUSDT"]
TOP_N = 20

# Excluded from breadth universe: stablecoins, wrapped assets, leveraged tokens.
# Kept explicit so new pegged assets are easy to audit.
EXCLUDE_SYMBOLS = {
    # --- stablecoins / USD pegs ---
    "USDT", "USDC", "DAI", "BUSD", "TUSD", "FDUSD", "USDE", "USDD", "PYUSD",
    "USDS", "USD1", "RLUSD", "USDP", "FRAX", "LUSD", "CRVUSD", "GUSD", "USDN",
    "EURS", "MIM", "DOLA", "GHO", "SUSD", "UST", "USTC", "USDB", "USDY",
    "USDT0", "USDEB",
    # --- wrapped / staked / receipt assets (BTC & ETH) ---
    "WBTC", "WETH", "STETH", "WSTETH", "CETH", "CWBTC", "TBTC", "WBETH",
    "BTCB", "CBBTC", "WEETH", "EZETH", "RETH", "CBETH", "METH", "RSETH",
    "SFRXETH", "OSETH", "SOLVBTC", "LBTC", "BTTC",
    # --- leveraged / synthetic tokens ---
    "UP", "DOWN", "BULL", "BEAR", "FARM",
}

# Suffix heuristics for wrapped BTC / ETH variants (e.g. CBBTC, WEETH, TBTC).
# BTC and ETH themselves are the core assets and stay in the universe.
_WRAPPED_SUFFIXES = ("BTC", "ETH")


def is_excluded_symbol(symbol: str) -> bool:
    """Single source of truth for universe eligibility.

    Excludes stablecoins, wrapped/staked BTC-ETH variants and leveraged
    tokens, so every consumer (collector, loader, JSON generator) filters the
    same way — including recycled universe files from earlier runs.
    """
    sym = (symbol or "").upper().strip()
    if not sym:
        return True
    if sym in EXCLUDE_SYMBOLS:
        return True
    # USD-pegged tickers not caught by the explicit list (e.g. NEWUSD).
    if sym.endswith("USD") and sym not in ("USDT",):
        return True
    # Wrapped BTC / ETH variants: CBBTC, WBTC, TBTC, WEETH, WSTETH, ...
    if sym not in ("BTC", "ETH") and sym.endswith(_WRAPPED_SUFFIXES):
        return True
    return False

# Factor weights (must sum to 1.0) - UNCHANGED since 1.0.0
FACTOR_WEIGHTS = {
    "trend": 0.25,
    "breadth": 0.20,
    "spot_flow": 0.20,
    "leverage": 0.15,
    "valuation": 0.20,
}

FACTOR_CN = {
    "trend": "趋势结构", "breadth": "市场广度", "spot_flow": "现货资金",
    "leverage": "杠杆风险", "valuation": "情绪估值",
}

# Sub-factor weights
SUB_WEIGHTS = {
    "trend": {"T1": 0.35, "T2": 0.25, "T3": 0.15, "T4": 0.25},
    "breadth": {"B1": 0.35, "B2": 0.30, "B3": 0.20, "B4": 0.15},
    "spot_flow": {"S1": 0.35, "S2": 0.20, "S3": 0.20, "S4": 0.25},
    "leverage": {"L1": 0.30, "L2": 0.30, "L3": 0.20, "L4": 0.20},
    "valuation": {"V1": 0.25, "V2": 0.25, "V3": 0.25, "V4": 0.25},
}

# Rolling percentile window (days) - 3 years
LOOKBACK_DAYS = 1095
MIN_SAMPLES = 60
MIN_COVERAGE = 0.70
PUBLISH_MIN_WEIGHT_COVERAGE = 0.80
STALE_DATA_DAYS = 3

CYCLE_STAGES = [
    (0, 20, "冰封期", "FROZEN"),
    (20, 40, "蓄势期", "ACCUMULATION"),
    (40, 60, "修复期", "RECOVERY"),
    (60, 80, "扩张期", "EXPANSION"),
    (80, 100, "过热期", "OVERHEAT"),
]

# Explicit status vocabulary (2.0 P0 requirement)
STATUS_NORMAL = "NORMAL"
STATUS_WARMING = "WARMING UP"
STATUS_INSUFFICIENT = "DATA INSUFFICIENT"
STATUS_API_ERROR = "API ERROR"
STATUS_STALE = "STALE DATA"

REQUEST_TIMEOUT = int(os.getenv("FWI_REQUEST_TIMEOUT", "12"))
MAX_RETRIES = int(os.getenv("FWI_MAX_RETRIES", "2"))
# CoinPaprika free tier is the slowest source (large /tickers payload). Give it
# a longer budget plus an extra attempt so stale-cache fallback is rarer.
COINPAPRIKA_TIMEOUT = int(os.getenv("FWI_COINPAPRIKA_TIMEOUT", "30"))
COINPAPRIKA_RETRIES = int(os.getenv("FWI_COINPAPRIKA_RETRIES", "3"))
RATE_LIMIT_SLEEP = 0.25

# Data source identifiers (never mix silently)
SOURCE_BINANCE = "Binance"
SOURCE_BYBIT = "Bybit"
SOURCE_OKX = "OKX"
SOURCE_COINPAPRIKA = "CoinPaprika"
SOURCE_FNG = "Alternative.me"
SOURCE_GATE = "Gate.io"

BRAND_SLOGAN_CN = "人生发财靠康波，币圈发财靠鱼波。"
BRAND_SLOGAN_EN = "READ THE CYCLE. NOT JUST THE PRICE."

# Version history - every formula change must be recorded here.
MODEL_VERSION_HISTORY = [
    {
        "version": "FWI-1.0.0",
        "released": "2026-11-28",
        "type": "formula",
        "summary": "初始五因子模型：FWI=0.25T+0.20B+0.20S+0.15L+0.20V；CM；FRI；3年滚动历史百分位标准化。",
        "formula_changed": True,
        "history_restated": False,
    },
    {
        "version": "FWI-2.0.0",
        "released": "2026-11-29",
        "type": "platform",
        "summary": (
            "新增研究层：周期镜像、因子归因、温度地图、每日报告、历史事件、"
            "Walk-forward 回测、三态数据质量体系、半圆仪表盘与 7 页终端。"
            "核心 FWI/CM/FRI 公式与权重未改动，历史读数不重算、不覆盖。"
        ),
        "formula_changed": False,
        "history_restated": False,
        "changes": [
            "P0 修复：总覆盖率改为按因子权重加权的真实覆盖率（Σ w_i × coverage_i）",
            "新增 MODEL_STATUS / DATA_COVERAGE / HISTORY_STATUS 三态分离",
            "新增 STALE DATA / API ERROR 检测与标准化未来数据泄漏自检",
            "history.json 采用合并保护，旧日期读数不再被覆盖；新增年度分片",
            "新增 FISH WAVE CYCLE MIRROR / ATTRIBUTION / HEATMAP / DAILY REPORT",
            "新增历史事件标记（日期经公开资料核实，覆盖外事件标注无读数）",
            "新增 Walk-forward 分区间回测，保留 1.0 全部回测字段",
        ],
    },
]


def utc_now_iso() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
