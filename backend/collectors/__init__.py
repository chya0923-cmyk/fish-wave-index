"""Data collectors. Each adapter runs independently; failures are isolated."""
from .base import BaseCollector
from .binance import BinanceCollector
from .bybit import BybitCollector
from .okx import OKXCollector
from .coinpaprika import CoinPaprikaCollector
from .gateio import GateCollector
from .fear_greed import FearGreedCollector

__all__ = [
    "BaseCollector", "BinanceCollector", "BybitCollector",
    "OKXCollector", "CoinPaprikaCollector", "FearGreedCollector", "GateCollector",
]
