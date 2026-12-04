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

/* ---------------- WebSocket providers (true real-time, tick-by-tick) ----------------
 *
 * 中国大陆可达性说明（2026-12 实测，绕过代理直连）：
 *   wss://stream.binance.com      ❌ 被封
 *   wss://ws.okx.com              ❌ 被封
 *   wss://stream.bybit.com        ❌ 被封
 *   wss://data-stream.binance.vision  ✅ 通（Binance 官方公开行情镜像，无需 Key）
 *   wss://api.gateio.ws/ws/v4/        ✅ 通
 * 所以主源用 binance.vision，备源用 Gate.io。若将来镜像也被拦，只需在这里换 URL。
 */

type WsProvider = {
  name: string
  url: string
  subscribe?: (ws: WebSocket) => void
  parse: (data: any) => Pair | null
}

const WS_PROVIDERS: WsProvider[] = [
  {
    name: 'Binance',
    // /stream?streams= 是官方多流端点；单流 /ws/<name> 只保证一条流。
    url: 'wss://data-stream.binance.vision/stream?streams=btcusdt@ticker/ethusdt@ticker',
    parse: (d) => {
      // 多流端点外层包了 { stream, data }，单流端点没有包裹层，两种都兼容。
      const t = d && d.data ? d.data : d
      if (!t || !t.s || !t.c) return null
      const q: LiveQuote = { price: +t.c, change24h: t.P !== undefined ? +t.P : null, source: 'Binance', ts: Date.now() }
      return t.s === 'BTCUSDT' ? { BTC: q, ETH: null as any } : { BTC: null as any, ETH: q }
    },
  },
  {
    name: 'Gate.io',
    url: 'wss://api.gateio.ws/ws/v4/',
    subscribe: (ws) => ws.send(JSON.stringify({
      time: Math.floor(Date.now() / 1000),
      channel: 'spot.tickers',
      event: 'subscribe',
      payload: ['BTC_USDT', 'ETH_USDT'],
    })),
    parse: (d) => {
      // 只处理 update 帧；subscribe 的 ack 帧没有 result.currency_pair。
      if (!d || d.event !== 'update' || !d.result) return null
      const t = d.result
      const last = parseFloat(t.last)
      if (!Number.isFinite(last)) return null
      const chg = parseFloat(t.change_percentage)
      const q: LiveQuote = {
        price: last,
        change24h: Number.isFinite(chg) ? chg : null,
        source: 'Gate.io',
        ts: Date.now(),
      }
      return t.currency_pair === 'BTC_USDT' ? { BTC: q, ETH: null as any } : { BTC: null as any, ETH: q }
    },
  },
]

/* ---------------- HTTP fallback providers (polled only if WS fails) ----------------
 * 同样按大陆可达性排序：Gate.io REST 与 binance.vision REST 都实测可直连；
 * CoinGecko / api.binance.com / api.coinpaprika.com 在大陆均不可达，已移除。
 */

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
    name: 'Gate.io',
    fetch: async () => {
      const [b, e] = await Promise.all([
        getJson('https://api.gateio.ws/api/v4/spot/tickers?currency_pair=BTC_USDT'),
        getJson('https://api.gateio.ws/api/v4/spot/tickers?currency_pair=ETH_USDT'),
      ])
      const pb = parseFloat(b?.[0]?.last), pe = parseFloat(e?.[0]?.last)
      if (!Number.isFinite(pb) || !Number.isFinite(pe)) throw new Error('bad payload')
      const ts = Date.now()
      return {
        BTC: { price: pb, change24h: parseFloat(b[0].change_percentage) || null, source: 'Gate.io', ts },
        ETH: { price: pe, change24h: parseFloat(e[0].change_percentage) || null, source: 'Gate.io', ts },
      }
    },
  },
  {
    name: 'Binance',
    fetch: async () => {
      const [b, e] = await Promise.all([
        getJson('https://data-api.binance.vision/api/v3/ticker/24hr?symbol=BTCUSDT'),
        getJson('https://data-api.binance.vision/api/v3/ticker/24hr?symbol=ETHUSDT'),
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
 * when no WebSocket can be established. No API keys, all free public endpoints,
 * all reachable from mainland China without a VPN.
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
    let openedAt = 0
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
          openedAt = Date.now()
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
          // 稳定跑过 60 秒后断开，说明这条链路本身没问题，下次仍从主源重试；
          // 刚连上就断则视为该源不可用，降级到下一个。
          pi = Date.now() - openedAt > 60_000 ? 0 : pi + 1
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
