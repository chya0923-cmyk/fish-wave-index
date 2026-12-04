"""Load local CSV history and compute all factors + composite indices."""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path
from typing import Any, Dict, List

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from config import DATA_DIR, MIN_SAMPLES, is_excluded_symbol  # noqa: E402
from indicators import trend, breadth, spot_flow, leverage, valuation  # noqa: E402
from engine import compute_fwi, compute_cm, compute_fri, assess  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("fwi.calc")


def load(name: str) -> pd.DataFrame:
    path = DATA_DIR / f"{name}.csv"
    if not path.exists():
        return pd.DataFrame()
    try:
        df = pd.read_csv(path, index_col="timestamp", parse_dates=True)
        df.index = pd.to_datetime(df.index, utc=True)
        return df.sort_index()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Failed to load %s: %s", path.name, exc)
        return pd.DataFrame()


def load_freshest(names: List[str]) -> pd.DataFrame:
    """Pick the freshest series; on a tie prefer the one with deeper history.

    Binance OI only retains ~30 days, while the Gate.io fallback reaches back
    years. When both end on the same day the old rule picked the 29-row Binance
    file, starving the 3-year percentile (L1/L2 became NaN). Depth breaks ties.
    """
    best = pd.DataFrame()
    best_key = None
    for name in names:
        df = load(name)
        if df.empty:
            continue
        # 1) prefer a series long enough for the 3y percentile, 2) then freshest,
        # 3) then deepest. A 30-row Binance file must not outrank Gate.io's
        # multi-year history just because it ends a few hours later.
        key = (1 if len(df) >= MIN_SAMPLES else 0, df.index.max(), len(df))
        if best_key is None or key > best_key:
            best, best_key = df, key
    return best


def load_data() -> Dict[str, Any]:
    btc, eth = load("binance_spot_BTCUSDT_1d"), load("binance_spot_ETHUSDT_1d")
    # Prefer whichever labelled source is fresher: Binance futures or Gate.io fallback.
    fb = load_freshest(["binance_funding_BTCUSDT", "gateio_funding_BTCUSDT"])
    fe = load_freshest(["binance_funding_ETHUSDT", "gateio_funding_ETHUSDT"])
    ob = load_freshest(["binance_oi_BTCUSDT", "gateio_oi_BTCUSDT"])
    oe = load_freshest(["binance_oi_ETHUSDT", "gateio_oi_ETHUSDT"])
    fut_b = load_freshest(["binance_futures_BTCUSDT_1d", "gateio_futures_BTCUSDT_1d"])
    fut_e = load_freshest(["binance_futures_ETHUSDT_1d", "gateio_futures_ETHUSDT_1d"])

    funding = pd.concat([fb.assign(symbol="BTC"), fe.assign(symbol="ETH")]) if not fb.empty or not fe.empty else pd.DataFrame()
    if not funding.empty and "funding_rate" in funding.columns:
        funding = funding[["funding_rate"]]

    oi = pd.DataFrame()
    if not ob.empty and "oi_value" in ob.columns:
        oi = ob[["oi_value"]].rename(columns={"oi_value": "oi_value"})
    if not oe.empty and "oi_value" in oe.columns:
        ev = oe[["oi_value"]].rename(columns={"oi_value": "oi_value"})
        oi = ev if oi.empty else oi.add(ev, fill_value=0)

    futures_volume = pd.DataFrame()
    if not fut_b.empty and "quote_volume" in fut_b.columns:
        futures_volume = fut_b[["quote_volume"]].rename(columns={"quote_volume": "volume"})
    if not fut_e.empty and "quote_volume" in fut_e.columns:
        ev = fut_e[["quote_volume"]].rename(columns={"quote_volume": "volume"})
        futures_volume = ev if futures_volume.empty else futures_volume.add(ev, fill_value=0)

    asset_history: Dict[str, pd.DataFrame] = {}
    volumes: Dict[str, pd.Series] = {}
    # Primary breadth history: Binance 1D K-lines for TOP-N + core assets (3y).
    for path in DATA_DIR.glob("binance_asset_*.csv"):
        sym = path.stem.replace("binance_asset_", "")
        if is_excluded_symbol(sym):
            # Stablecoins / wrapped assets must never enter breadth or EMA stats.
            logger.info("Skipping excluded asset history: %s", sym)
            continue
        df = load(f"binance_asset_{sym}")
        if df.empty:
            continue
        asset_history[sym] = df
        if "quote_volume" in df.columns:
            volumes[sym] = df["quote_volume"]
    if not btc.empty:
        asset_history.setdefault("BTC", btc)
    if not eth.empty:
        asset_history.setdefault("ETH", eth)
    # CoinPaprika 80-day market-cap history only (not used for EMA/SMA).
    for path in DATA_DIR.glob("coinpaprika_asset_*.csv"):
        sym = path.stem.replace("coinpaprika_asset_", "")
        df = load(f"coinpaprika_asset_{sym}")
        if not df.empty and "market_cap" in df.columns:
            if sym == "BTC":
                pass  # market cap handled separately below

    mcap = pd.DataFrame()
    if "BTC" in asset_history and "market_cap" in asset_history["BTC"].columns:
        mcap = asset_history["BTC"][["market_cap"]]

    universe = []
    for upath in (DATA_DIR / "universe.json", DATA_DIR / "coinpaprika_universe.json"):
        if not upath.exists():
            continue
        try:
            data = json.loads(upath.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                universe = data
                break
        except Exception:  # noqa: BLE001
            pass
    # A recycled universe file may still carry stablecoins / wrapped assets.
    universe = [a for a in universe if not is_excluded_symbol(a.get("symbol"))]

    return {
        "BTCUSDT": btc, "ETHUSDT": eth,
        "FUNDING": funding, "OI": oi, "FUTURES_VOLUME": futures_volume,
        "FNG": load("fear_greed"), "MARKET_CAP": mcap,
        "ASSET_HISTORY": asset_history,
        "ASSET_VOLUMES": pd.DataFrame(volumes) if volumes else pd.DataFrame(),
        "UNIVERSE": universe,
    }


def calculate() -> Dict[str, Any]:
    data = load_data()
    factors = {
        "trend": trend.compute(data),
        "breadth": breadth.compute(data),
        "spot_flow": spot_flow.compute(data),
        "leverage": leverage.compute(data),
        "valuation": valuation.compute(data),
    }
    fwi = compute_fwi(factors)
    cm = compute_cm(fwi, factors["trend"])
    fri = compute_fri(data, factors)
    cycle = assess(fwi, cm)
    return {
        "data": data, "factors": factors, "fwi": fwi,
        "cm": cm, "fri": fri, "cycle": cycle,
    }


if __name__ == "__main__":
    result = calculate()
    print(json.dumps({
        "fwi": result["fwi"]["latest"], "status": result["fwi"]["status"],
        "cm": result["cm"]["latest"], "fri": result["fri"]["latest"],
        "stage": result["cycle"]["stage"],
        "factor_scores": {k: v["series"].dropna().iloc[-1] if not v["series"].dropna().empty else None
                          for k, v in result["factors"].items()},
    }, ensure_ascii=False, indent=2, default=str))
