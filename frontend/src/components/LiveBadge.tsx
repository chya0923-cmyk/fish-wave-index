import { useEffect, useState } from 'react'
import { getLiveState, type LiveState, subscribeLive } from '../services/live'

function fmtAge(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '—'
  if (sec < 60) return `${Math.round(sec)} 秒`
  if (sec < 3600) return `${Math.round(sec / 60)} 分钟`
  return `${(sec / 3600).toFixed(1)} 小时`
}

/**
 * Data-freshness badge: shows whether the numbers on screen come from the live
 * service (refreshed server-side every few minutes) or from the committed
 * snapshot (GitHub Actions), and how old the snapshot is.
 */
export default function LiveBadge({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<LiveState>(getLiveState())
  const [, setTick] = useState(0)

  useEffect(() => subscribeLive(setState), [])
  useEffect(() => {
    const t = window.setInterval(() => setTick((v) => v + 1), 1000)
    return () => window.clearInterval(t)
  }, [])

  if (state.mode === 'off') return null

  const isLive = state.mode === 'live' && state.lastOk !== null
  const age = isLive
    ? (state.dataAge ?? 0) + (Date.now() - (state.lastOk ?? 0)) / 1000
    : null

  const dot = isLive ? 'bg-up' : 'bg-amber'
  const tone = isLive ? 'text-up/90' : 'text-amber'
  const label = isLive ? '实时' : '快照'
  const hint = isLive
    ? `数据每 5 分钟服务端重算 · 快照年龄 ${fmtAge(age ?? 0)}`
    : `实时服务暂不可达${state.lastError ? `（${state.lastError}）` : ''}，已回退到静态快照`

  return (
    <span className={`inline-flex items-center gap-1.5 ${tone}`} title={hint}>
      <span className="relative flex h-1.5 w-1.5">
        <span className={`absolute inline-flex h-full w-full rounded-full ${dot} ${isLive ? 'animate-ping opacity-60' : 'opacity-40'}`} />
        <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      <span className="text-[10px] font-medium tracking-wide">{label}</span>
      {!compact && isLive && (
        <span className="num text-[10px] text-dim">{fmtAge(age ?? 0)}前</span>
      )}
    </span>
  )
}
