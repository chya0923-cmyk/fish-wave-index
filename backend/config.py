"""FISH WAVE INDEX 1.0 - configuration and shared constants."""
from __future__ import annotations

import os
from pathlib import Path

MODEL_VERSION = "FWI-1.0.0"
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "raw"
PUBLIC_DATA_DIR = ROOT / "public" / "data"

# Core universe
CORE_SYMBOLS = ["BTCUSDT", "ETHUSDT"]
TOP_N = 20

# Excluded from breadth universe: stablecoins, wrapped assets, leveraged tokens.
EXCLUDE_SYMBOLS = {
    "USDT", "USDC", "DAI", "BUSD", "TUSD", "FDUSD", "USDE", "USDD", "PYUSD",
    "WBTC", "WETH", "STETH", "WSTETH", "CETH", "CWBTC", "TBTC", "WBETH",
    "BTCB", "BTTC", "USDP", "FRAX", "LUSD", "CRVUSD", "GUSD", "USDN", "EURS",
    "UP", "DOWN", "BULL", "BEAR", "FARM",
}

# Factor weights (must sum to 1.0)
FACTOR_WEIGHTS = {
    "trend": 0.25,
    "breadth": 0.20,
    "spot_flow": 0.20,
    "leverage": 0.15,
    "valuation": 0.20,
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

CYCLE_STAGES = [
    (0, 20, "冰封期", "FROZEN"),
    (20, 40, "蓄势期", "ACCUMULATION"),
    (40, 60, "修复期", "RECOVERY"),
    (60, 80, "扩张期", "EXPANSION"),
    (80, 100, "过热期", "OVERHEAT"),
]

REQUEST_TIMEOUT = 20
MAX_RETRIES = 3
RATE_LIMIT_SLEEP = 0.25

# Data source identifiers (never mix silently)
SOURCE_BINANCE = "Binance"
SOURCE_BYBIT = "Bybit"
SOURCE_OKX = "OKX"
SOURCE_COINPAPRIKA = "CoinPaprika"
SOURCE_FNG = "Alternative.me"


def utc_now_iso() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
