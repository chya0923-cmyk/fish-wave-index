"""Collect all free public market data, merge incrementally into local CSV history.

Every adapter is independent - one failing source never stops the others.
Primary spot data: Binance (api.binance.com -> data-api.binance.vision mirror).
Futures fallback: Gate.io public USDT perpetuals when Binance futures is blocked.
"""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path
from typing import Any, Dict, List

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import (  # noqa: E402
    CORE_SYMBOLS, DATA_DIR, MODEL_VERSION, SOURCE_BINANCE, SOURCE_COINPAPRIKA,
    SOURCE_FNG, TOP_N, is_excluded_symbol, utc_now_iso,
)
from collectors import (  # noqa: E402
    BinanceCollector, BybitCollector, OKXCollector, CoinPaprikaCollector,
    FearGreedCollector, GateCollector,
)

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
            old.index = pd.to_datetime(old.index, utc=True)
            df.index = pd.to_datetime(df.index, utc=True)
            df = pd.concat([old, df])
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not merge %s: %s", path.name, exc)
    else:
        df.index = pd.to_datetime(df.index, utc=True)
    df = df[~df.index.duplicated(keep="last")].sort_index()
    for col in ("close", "price", "oi_value", "oi"):
        if col in df.columns:
            before = len(df)
            df = df[df[col].isna() | (df[col] > 0)]
            if len(df) < before:
                logger.warning("Dropped %d invalid rows from %s", before - len(df), name)
    df.to_csv(path)
    return True


def _load_universe() -> List[Dict[str, Any]]:
    for name in ("universe.json", "coinpaprika_universe.json"):
        path = DATA_DIR / name
        if not path.exists():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                return data
        except Exception as exc:  # noqa: BLE001
            logger.warning("Could not read %s: %s", name, exc)
    return []


def collect() -> Dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    statuses: list[Dict[str, Any]] = []
    market: Dict[str, Any] = {
        "btc": {}, "eth": {}, "global": {},
        "cross_check": [], "source_statuses": statuses,
        "collected_at": utc_now_iso(), "model_version": MODEL_VERSION,
    }

    okx = OKXCollector()
    gate = GateCollector()
    gate_used = False

    # --- Binance spot + futures (primary) ---
    binance = BinanceCollector()
    frames: Dict[str, pd.DataFrame] = {}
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
    statuses.append(dict(binance.status))

    # --- Gate.io fallback for missing futures series (funding / OI / futures volume) ---
    for sym in CORE_SYMBOLS:
        base = sym.replace("USDT", "")
        contract = f"{base}_USDT"
        # Funding / OI are always refreshed from Gate.io: it is the only free
        # source that reaches back far enough (Binance serves ~30 days of both,
        # which is below the 60-sample minimum the percentile needs).
        df = gate.get_funding(contract, 1000)
        if not df.empty:
            save_frame(df, f"gateio_funding_{sym}")
            gate_used = True
            logger.info("Gate.io funding refreshed for %s (%d rows)", sym, len(df))
        # Daily granularity: the 3-year rolling percentile needs ~1000 samples
        # (hourly contract stats only reach back ~6 weeks).
        df = gate.get_open_interest_hist(contract, "1d", 1000)
        if not df.empty:
            save_frame(df, f"gateio_oi_{sym}")
            gate_used = True
            logger.info("Gate.io OI refreshed for %s (%d rows)", sym, len(df))
        if f"futures_{sym}_1d" not in frames:
            df = gate.get_futures_klines(contract, "1d", 1000)
            if not df.empty:
                save_frame(df, f"gateio_futures_{sym}_1d")
                gate_used = True
                logger.info("Gate.io futures-volume fallback used for %s", sym)

    # Quote fallback chain: Binance -> OKX -> Gate.io (all labelled).
    if not market["btc"]:
        quote = okx.get_quote_24h("BTC-USDT") or gate.get_quote_24h("BTC_USDT")
        if quote:
            market["btc"] = quote
            logger.info("Used fallback BTC quote from %s", quote.get("source"))
    if not market["eth"]:
        quote = okx.get_quote_24h("ETH-USDT") or gate.get_quote_24h("ETH_USDT")
        if quote:
            market["eth"] = quote
            logger.info("Used fallback ETH quote from %s", quote.get("source"))

    # --- Cross-check (never merged into primary indicators) ---
    for collector, fn in ((BybitCollector(), "verify_btc"), (okx, "verify_btc"), (gate, "verify_btc")):
        try:
            market["cross_check"].append(getattr(collector, fn)())
        except Exception as exc:  # noqa: BLE001
            logger.warning("%s cross-check failed: %s", collector.name, exc)
        statuses.append(dict(collector.status))

    # --- CoinPaprika: global market cap + TOP-N metadata (may be geo-blocked) ---
    paprika = CoinPaprikaCollector()
    universe: List[Dict[str, Any]] = []
    universe_source = "existing"
    universe_stale = True          # True whenever the list came from a cached file
    global_stale = True
    try:
        result = paprika.collect_all()
        if result["global"]:
            market["global"] = dict(result["global"])
            market["global"]["source"] = SOURCE_COINPAPRIKA
            market["global"]["stale"] = False
            global_stale = False
        if result["universe"]:
            universe = [a for a in result["universe"] if not is_excluded_symbol(a.get("symbol"))][:TOP_N]
            universe_source = SOURCE_COINPAPRIKA
            universe_stale = False
            (DATA_DIR / "coinpaprika_universe.json").write_text(
                json.dumps(universe, ensure_ascii=False, indent=2), encoding="utf-8"
            )
        for sym, df in result["history"].items():
            save_frame(df, f"coinpaprika_asset_{sym}")
    except Exception as exc:  # noqa: BLE001
        logger.exception("CoinPaprika collection failed")
        paprika.status["status"] = "error"
        paprika.status["last_error"] = str(exc)[:300]
    statuses.append(dict(paprika.status))

    # Universe fallback: reuse the last saved list, otherwise build a real
    # TOP-N USDT list from Binance 24h quote volume (no fabricated names).
    if not universe:
        universe = [a for a in _load_universe() if not is_excluded_symbol(a.get("symbol"))]
        universe_stale = True
    if not universe:
        universe = binance.get_top_universe(TOP_N)
        universe_source = SOURCE_BINANCE if universe else "none"
        universe_stale = False
    # Always enforce the eligibility blacklist, even on a recycled list, then
    # top up to TOP_N from Binance's ranked universe when fewer than 20 remain.
    universe = [a for a in universe if not is_excluded_symbol(a.get("symbol"))][:TOP_N]
    if len(universe) < TOP_N:
        have = {a.get("symbol") for a in universe}
        for extra in binance.get_top_universe(TOP_N * 2):
            sym = extra.get("symbol")
            if sym and sym not in have and not is_excluded_symbol(sym):
                universe.append(extra)
                have.add(sym)
            if len(universe) >= TOP_N:
                break
    if universe:
        for i, a in enumerate(universe[:TOP_N], start=1):
            a.setdefault("rank", i)
            a.setdefault("source", universe_source)
        universe = universe[:TOP_N]
        (DATA_DIR / "universe.json").write_text(
            json.dumps(universe, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        market["universe_source"] = universe_source
        market["universe_stale"] = universe_stale
        market["global_stale"] = global_stale
        market["metadata_stale"] = universe_stale or global_stale
        market["eligibility_note"] = (
            "稳定币、封装/质押 BTC-ETH 与杠杆代币已从资产池剔除；"
            "metadata_stale=true 表示市值/排名来自缓存而非本次实时抓取。"
        )

    # Always refresh TOP-N daily K-lines, even if CoinPaprika failed. This is
    # what keeps market breadth current instead of frozen at the last run.
    refreshed = 0
    for asset in universe:
        sym = (asset.get("symbol") or "").upper()
        if not sym or sym in ("BTC", "ETH"):
            continue
        try:
            alt = binance.get_klines(f"{sym}USDT", "1d", 3)
            if not alt.empty:
                save_frame(alt, f"binance_asset_{sym}")
                refreshed += 1
        except Exception as exc:  # noqa: BLE001
            logger.warning("No Binance pair for %s: %s", sym, str(exc)[:100])
    logger.info("Refreshed %d/%d TOP-N asset K-line series", refreshed, max(0, len(universe) - 2))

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
