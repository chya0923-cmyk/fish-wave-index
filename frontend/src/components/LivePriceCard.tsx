import { useEffect, useRef, useState } from 'react'
import type { LiveQuote } from '../hooks/useLivePrice'
import { fmtNum } from '../utils/format'

type Flash = 'up' | 'down' | null

function fmtPrice(v: number): string {
  const digits = v >= 1000 ? 0 : 2
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Compact BTC/ETH quote card, ticks live from free public APIs. */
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
    <div className="rounded-xl border border-line/60 bg-elev/30 px-3.5 py-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wide text-muted">{symbol}</span>
        {live && (
          <span className="flex items-center gap-1 text-[9px] text-up/80" title="实时价格">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-up" />
          </span>
        )}
      </div>
      <div className={`num mt-1.5 text-[18px] font-medium transition-colors duration-150 sm:text-[19px] ${flashCls}`}>
        {price === null ? '—' : fmtPrice(price)}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1.5 text-[11px]">
        <span className={`num ${changeCls}`}>
          {change === null ? '—' : `${change > 0 ? '+' : ''}${fmtNum(change, 2)}%`}
        </span>
        <span className="text-[10px] text-dim">24H</span>
      </div>
    </div>
  )
}
