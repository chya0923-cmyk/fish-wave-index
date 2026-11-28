import { useEffect, useRef, useState } from 'react'
import type { LiveQuote } from '../hooks/useLivePrice'
import { fmtNum } from '../utils/format'

type Flash = 'up' | 'down' | null

function fmtPrice(v: number): string {
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** A market stat card whose BTC/ETH price ticks live from free public APIs. */
export default function LivePriceCard({ symbol, live, fallback }: {
  symbol: 'BTC' | 'ETH'
  live: LiveQuote | null
  fallback: { price: number | null; change24h: number | null; source: string | null }
}) {
  const [flash, setFlash] = useState<Flash>(null)
  const prev = useRef<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const price = live?.price ?? fallback.price
  const change = live?.change24h ?? fallback.change24h
  const source = live?.source ?? fallback.source ?? '—'

  useEffect(() => {
    if (live?.price == null) return
    const p = prev.current
    if (p !== null && live.price !== p) {
      setFlash(live.price > p ? 'up' : 'down')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setFlash(null), 700)
    }
    prev.current = live.price
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [live?.price])

  const flashCls = flash === 'up' ? 'text-up' : flash === 'down' ? 'text-risk' : 'text-slate-100'
  const changeCls = change === null ? 'text-muted' : change >= 0 ? 'text-up' : 'text-risk'

  return (
    <div className="relative rounded border border-line bg-base/40 px-4 py-3">
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-[0.14em] text-muted">{symbol}</div>
        {live && (
          <span className="flex items-center gap-1 font-mono text-[9px] tracking-wider text-up">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-up" />LIVE
          </span>
        )}
      </div>
      <div className={`mt-1 font-mono text-xl font-semibold tabular-nums transition-colors duration-150 ${flashCls}`}>
        {price === null ? '—' : fmtPrice(price)}
      </div>
      <div className="mt-0.5 text-[10px] text-muted">
        <span className={changeCls}>{change === null ? '—' : `${change > 0 ? '+' : ''}${fmtNum(change, 2)}%`}</span>
        <span> · {source}</span>
      </div>
    </div>
  )
}
