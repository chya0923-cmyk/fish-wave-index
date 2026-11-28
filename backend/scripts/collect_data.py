"""Collect all free public market data, merge incrementally into local CSV history.

Every adapter is independent - one failing source never stops the others.
"""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path
from typing import Any, Dict

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import CORE_SYMBOLS, DATA_DIR, MODEL_VERSION, SOURCE_BINANCE, SOURCE_COINPAPRIKA, SOURCE_FNG, utc_now_iso  # noqa: E402
from collectors import BinanceCollector, BybitCollector, OKXCollector, CoinPaprikaCollector, FearGreedCollector  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("fwi.collect")


def save_frame(df: pd.DataFrame, name: str) -> bool:
    if df is None or df.empty:
        return False
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path = DATA_DIR / f"{name}.csv"
    df = df.copy()
    if not isinstance(df.index, pd.DatetimeIndex):
        return False
    df.index.name = "timestamp"
    if path.exists():
        try:
            old = pd.read_csv(path, index_col="timestamp", parse_dates=True)
            df = pd.concat([old, df])
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not merge %s: %s", path.name, exc)
    df = df[~df.index.duplicated(keep="last")].sort_index()
    # basic anomaly filter: non-positive prices
    for col in ("close", "price", "oi_value", "oi"):
        if col in df.columns:
            before = len(df)
            df = df[df[col].isna() | (df[col] > 0)]
            if len(df) < before:
                logger.warning("Dropped %d invalid rows from %s", before - len(df), name)
    df.to_csv(path)
    return True


def collect() -> Dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    statuses: list[Dict[str, Any]] = []
    market: Dict[str, Any] = {
        "btc": {}, "eth": {}, "global": {},
        "cross_check": [], "source_statuses": statuses,
        "collected_at": utc_now_iso(), "model_version": MODEL_VERSION,
    }

    # Initialise OKX early: it is the quote fallback when Binance is geo-blocked (451).
    okx = OKXCollector()

    # --- Binance (primary) ---
    binance = BinanceCollector()
    try:
        frames = binance.collect_all(CORE_SYMBOLS)
        for name, df in frames.items():
            save_frame(df, f"binance_{name}")
        btc_t = binance.get_ticker_24h("BTCUSDT")
        eth_t = binance.get_ticker_24h("ETHUSDT")
        if btc_t:
            market["btc"] = {
                "price": float(btc_t["lastPrice"]),
                "change_24h_pct": float(btc_t["priceChangePercent"]),
                "high_24h": float(btc_t["highPrice"]),
                "low_24h": float(btc_t["lowPrice"]),
                "volume_24h_quote": float(btc_t["quoteVolume"]),
                "source": SOURCE_BINANCE,
            }
        if eth_t:
            market["eth"] = {
                "price": float(eth_t["lastPrice"]),
                "change_24h_pct": float(eth_t["priceChangePercent"]),
                "high_24h": float(eth_t["highPrice"]),
                "low_24h": float(eth_t["lowPrice"]),
                "volume_24h_quote": float(eth_t["quoteVolume"]),
                "source": SOURCE_BINANCE,
            }
    except Exception as exc:  # noqa: BLE001
        logger.exception("Binance collection failed")
        binance.status["status"] = "error"
        binance.status["last_error"] = str(exc)[:300]

    # Quote fallback: if Binance ticker is unavailable (e.g. geo-block 451 in
    # certain Actions regions), use OKX public quotes. The source is labelled.
    for key, okx_inst in (("btc", "BTC-USDT"), ("eth", "ETH-USDT")):
        if not market[key]:
            quote = okx.get_quote_24h(okx_inst)
            if quote:
                market[key] = quote
                logger.info("Used OKX fallback quote for %s", key)
    statuses.append(dict(binance.status))

    # --- Bybit / OKX (auxiliary, never merged) ---
    for collector, fn in ((BybitCollector(), "verify_btc"), (okx, "verify_btc")):
        try:
            info = getattr(collector, fn)()
            market["cross_check"].append(info)
        except Exception as exc:  # noqa: BLE001
            logger.warning("%s cross-check failed: %s", collector.name, exc)
        statuses.append(dict(collector.status))

    # --- CoinPaprika ---
    paprika = CoinPaprikaCollector()
    try:
        result = paprika.collect_all()
        if result["global"]:
            market["global"] = dict(result["global"])
            market["global"]["source"] = SOURCE_COINPAPRIKA
        (DATA_DIR / "coinpaprika_universe.json").write_text(
            json.dumps(result["universe"], ensure_ascii=False, indent=2), encoding="utf-8"
        )
        for sym, df in result["history"].items():
            save_frame(df, f"coinpaprika_asset_{sym}")
        # Fetch 3-year Binance daily K-lines for TOP-N constituents. This is the
        # actual source for breadth EMA50/SMA200 (CoinPaprika history is capped).
        # If Binance is geo-blocked in this runner region, skip rather than
        # wasting retries on every asset - existing CSV history is retained.
        if binance.status.get("status") == "ok":
            for asset in result["universe"]:
                sym = asset["symbol"]
                pair = f"{sym}USDT"
                if sym in ("BTC", "ETH"):
                    continue
                try:
                    alt = binance.get_klines(pair, "1d", 3)
                    if not alt.empty:
                        save_frame(alt, f"binance_asset_{sym}")
                except Exception as exc:  # noqa: BLE001
                    logger.warning("No Binance pair for %s: %s", sym, str(exc)[:100])
        else:
            logger.warning("Binance unavailable - retaining existing TOP-N K-line history")
    except Exception as exc:  # noqa: BLE001
        logger.exception("CoinPaprika collection failed")
        paprika.status["status"] = "error"
        paprika.status["last_error"] = str(exc)[:300]
    statuses.append(dict(paprika.status))

    # --- Fear & Greed ---
    fng_collector = FearGreedCollector()
    try:
        fng = fng_collector.get_history(1200)
        save_frame(fng, "fear_greed")
    except Exception as exc:  # noqa: BLE001
        logger.exception("Fear & Greed collection failed")
        fng_collector.status["status"] = "error"
        fng_collector.status["last_error"] = str(exc)[:300]
    statuses.append(dict(fng_collector.status))

    (DATA_DIR / "collector_status.json").write_text(
        json.dumps(statuses, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (DATA_DIR / "market.json").write_text(
        json.dumps(market, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    logger.info("Collection complete: %d sources, %d CSV files", len(statuses), len(list(DATA_DIR.glob('*.csv'))))
    return market


if __name__ == "__main__":
    collect()
