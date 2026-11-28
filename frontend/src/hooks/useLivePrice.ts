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

type Pair = { BTC: LiveQuote; ETH: LiveQuote }

/* ---------------- WebSocket providers (true real-time, tick-by-tick) ---------------- */

type WsProvider = {
  name: string
  url: string
  subscribe?: (ws: WebSocket) => void
  parse: (data: any) => Pair | null
}

const WS_PROVIDERS: WsProvider[] = [
  {
    name: 'Binance',
    url: 'wss://stream.binance.com:443/ws/btcusdt@ticker/ethusdt@ticker',
    parse: (d) => {
      if (!d || !d.s || !d.c) return null
      const q: LiveQuote = { price: +d.c, change24h: d.P !== undefined ? +d.P : null, source: 'Binance', ts: Date.now() }
      return d.s === 'BTCUSDT' ? { BTC: q, ETH: null as any } : { BTC: null as any, ETH: q }
    },
  },
  {
    name: 'OKX',
    url: 'wss://ws.okx.com:8443/ws/v5/public',
    subscribe: (ws) => ws.send(JSON.stringify({
      op: 'subscribe', args: [{ channel: 'tickers', instId: 'BTC-USDT' }, { channel: 'tickers', instId: 'ETH-USDT' }],
    })),
    parse: (d) => {
      if (d?.event === 'error' || !d?.data?.length) return null
      const t = d.data[0]
      const last = parseFloat(t.last), open = parseFloat(t.open24h)
      if (!Number.isFinite(last)) return null
      const q: LiveQuote = { price: last, change24h: open > 0 ? ((last / open) - 1) * 100 : null, source: 'OKX', ts: Date.now() }
      return t.instId === 'BTC-USDT' ? { BTC: q, ETH: null as any } : { BTC: null as any, ETH: q }
    },
  },
  {
    name: 'Bybit',
    url: 'wss://stream.bybit.com/v5/public/spot',
    subscribe: (ws) => ws.send(JSON.stringify({ op: 'subscribe', args: ['tickers.BTCUSDT', 'tickers.ETHUSDT'] })),
    parse: (d) => {
      if (!d?.data) return null
      const t = d.data
      const last = parseFloat(t.lastPrice), open = parseFloat(t.openPrice)
      if (!Number.isFinite(last)) return null
      const q: LiveQuote = { price: last, change24h: open > 0 ? ((last / open) - 1) * 100 : null, source: 'Bybit', ts: Date.now() }
      return t.symbol === 'BTCUSDT' ? { BTC: q, ETH: null as any } : { BTC: null as any, ETH: q }
    },
  },
]

/* ---------------- HTTP fallback providers (polled only if WS fails) ---------------- */

async function getJson(url: string, timeout = 5000): Promise<any> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeout)
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally { clearTimeout(timer) }
}

const HTTP_PROVIDERS: Array<{ name: string; fetch: () => Promise<Pair> }> = [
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
]

/**
 * True real-time BTC/ETH quotes. Tries WebSocket providers first (push, ~1s),
 * automatically reconnects / fails over, and falls back to HTTP polling only
 * when no WebSocket can be established. No API keys, all free public endpoints.
 */
export function useLivePrice(_intervalMs = 5000, enabled = true) {
  const [prices, setPrices] = useState<LivePrices>({ BTC: null, ETH: null, live: false, lastUpdate: null })
  const [mode, setMode] = useState<'ws' | 'http' | 'none'>('none')
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    if (!enabled) return
    let ws: WebSocket | null = null
    let pi = 0
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let disposed = false

    const push = (partial: Pair) => {
      if (!mounted.current || disposed) return
      setPrices(prev => ({
        BTC: partial.BTC ?? prev.BTC,
        ETH: partial.ETH ?? prev.ETH,
        live: true,
        lastUpdate: Date.now(),
      }))
    }

    const startHttp = () => {
      if (disposed || pollTimer) return
      setMode('http')
      let hi = 0
      const poll = async () => {
        for (let a = 0; a < HTTP_PROVIDERS.length; a++) {
          const p = HTTP_PROVIDERS[(hi + a) % HTTP_PROVIDERS.length]
          try { const data = await p.fetch(); hi = (hi + a) % HTTP_PROVIDERS.length; push(data); return }
          catch { /* next */ }
        }
        if (mounted.current) setPrices(prev => ({ ...prev, live: false }))
      }
      poll()
      pollTimer = setInterval(poll, 3000)
    }

    const connect = () => {
      if (disposed || pi >= WS_PROVIDERS.length) { startHttp(); return }
      const provider = WS_PROVIDERS[pi]
      try {
        ws = new WebSocket(provider.url)
        const opened = setTimeout(() => { if (ws?.readyState !== WebSocket.OPEN) { try { ws?.close() } catch {} } }, 6000)

        ws.onopen = () => {
          clearTimeout(opened)
          if (disposed) return
          setMode('ws')
          provider.subscribe?.(ws!)
        }
        ws.onmessage = (e) => {
          if (disposed) return
          try {
            const partial = provider.parse(JSON.parse(e.data))
            if (partial) push(partial)
          } catch { /* ignore non-ticker frames (e.g. subscribe acks) */ }
        }
        ws.onerror = () => { clearTimeout(opened) }
        ws.onclose = () => {
          clearTimeout(opened)
          if (disposed) return
          pi += 1
          reconnectTimer = setTimeout(connect, 800)
        }
      } catch {
        pi += 1
        reconnectTimer = setTimeout(connect, 800)
      }
    }

    connect()
    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (pollTimer) clearInterval(pollTimer)
      if (ws) { try { ws.close() } catch {} }
    }
  }, [enabled])

  return { ...prices, mode }
}
