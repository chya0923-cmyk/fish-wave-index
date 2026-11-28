import { useCallback, useEffect, useRef, useState } from 'react'

export type LiveQuote = {
  price: number
  change24h: number | null
  source: string
  ts: number
}

export type LivePrices = {
  BTC: LiveQuote | null
  ETH: LiveQuote | null
  live: boolean          // at least one live source responded
  lastUpdate: number | null
}

type Provider = {
  name: string
  fetch: () => Promise<{ BTC: LiveQuote; ETH: LiveQuote }>
}

async function getJson(url: string, timeout = 6000): Promise<any> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

const PROVIDERS: Provider[] = [
  {
    name: 'CoinGecko',
    fetch: async () => {
      const d = await getJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true')
      if (!d?.bitcoin?.usd || !d?.ethereum?.usd) throw new Error('bad payload')
      const ts = Date.now()
      return {
        BTC: { price: d.bitcoin.usd, change24h: d.bitcoin.usd_24h_change ?? null, source: 'CoinGecko', ts },
        ETH: { price: d.ethereum.usd, change24h: d.ethereum.usd_24h_change ?? null, source: 'CoinGecko', ts },
      }
    },
  },
  {
    name: 'Binance',
    fetch: async () => {
      const [b, e] = await Promise.all([
        getJson('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT'),
        getJson('https://api.binance.com/api/v3/ticker/24hr?symbol=ETHUSDT'),
      ])
      const ts = Date.now()
      return {
        BTC: { price: +b.lastPrice, change24h: +b.priceChangePercent, source: 'Binance', ts },
        ETH: { price: +e.lastPrice, change24h: +e.priceChangePercent, source: 'Binance', ts },
      }
    },
  },
  {
    name: 'OKX',
    fetch: async () => {
      const [b, e] = await Promise.all([
        getJson('https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT'),
        getJson('https://www.okx.com/api/v5/market/ticker?instId=ETH-USDT'),
      ])
      if (b?.code !== '0' || e?.code !== '0') throw new Error('bad payload')
      const ts = Date.now()
      const pct = (t: any) => {
        const open = parseFloat(t.open24h), last = parseFloat(t.last)
        return open > 0 ? ((last / open) - 1) * 100 : null
      }
      return {
        BTC: { price: parseFloat(b.data[0].last), change24h: pct(b.data[0]), source: 'OKX', ts },
        ETH: { price: parseFloat(e.data[0].last), change24h: pct(e.data[0]), source: 'OKX', ts },
      }
    },
  },
  {
    name: 'Bybit',
    fetch: async () => {
      const d = await getJson('https://api.bybit.com/v5/market/tickers?category=spot')
      if (d?.retCode !== 0) throw new Error('bad payload')
      const find = (s: string) => d.result.list.find((x: any) => x.symbol === s)
      const b = find('BTCUSDT'), e = find('ETHUSDT')
      if (!b || !e) throw new Error('missing symbol')
      const ts = Date.now()
      const pct = (t: any) => {
        const last = parseFloat(t.lastPrice), open = parseFloat(t.openPrice)
        return open > 0 ? ((last / open) - 1) * 100 : null
      }
      return {
        BTC: { price: parseFloat(b.lastPrice), change24h: pct(b), source: 'Bybit', ts },
        ETH: { price: parseFloat(e.lastPrice), change24h: pct(e), source: 'Bybit', ts },
      }
    },
  },
  {
    name: 'Kraken',
    fetch: async () => {
      const d = await getJson('https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD')
      if (d?.error?.length || !d?.result) throw new Error('bad payload')
      const ts = Date.now()
      const read = (key: string) => {
        const t = d.result[key]
        if (!t) throw new Error('missing pair')
        const last = parseFloat(t.c[0]), open = parseFloat(t.o)
        if (!Number.isFinite(last)) throw new Error('bad price')
        return { price: last, change24h: open > 0 ? ((last / open) - 1) * 100 : null, source: 'Kraken', ts }
      }
      // Kraken uses XBT for BTC; ETH key varies by response (XETHZUSD / ETHUSD).
      const ethKey = Object.keys(d.result).find(k => k.includes('ETH')) ?? 'XETHZUSD'
      return { BTC: read('XXBTZUSD'), ETH: read(ethKey) }
    },
  },
]

/**
 * Polls free public market APIs from the browser (no keys). Falls back through
 * providers on failure. Rate-limited to `intervalMs` to respect free tiers.
 */
export function useLivePrice(intervalMs = 5000, enabled = true) {
  const [prices, setPrices] = useState<LivePrices>({ BTC: null, ETH: null, live: false, lastUpdate: null })
  const providerIdx = useRef(0)
  const mounted = useRef(true)

  const poll = useCallback(async () => {
    if (!enabled) return
    for (let attempt = 0; attempt < PROVIDERS.length; attempt++) {
      const i = (providerIdx.current + attempt) % PROVIDERS.length
      const p = PROVIDERS[i]
      try {
        const data = await p.fetch()
        if (!mounted.current) return
        providerIdx.current = i
        setPrices({ ...data, live: true, lastUpdate: Date.now() })
        return
      } catch { /* try next provider */ }
    }
    if (mounted.current) setPrices(prev => ({ ...prev, live: false }))
  }, [enabled])

  useEffect(() => {
    mounted.current = true
    poll()
    const id = setInterval(poll, intervalMs)
    return () => { mounted.current = false; clearInterval(id) }
  }, [poll, intervalMs])

  return prices
}
