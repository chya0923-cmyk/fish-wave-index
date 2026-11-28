import type { ReactNode } from 'react'
import { statusTone } from './Layout'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-line bg-panel ${className}`}>{children}</section>
}

export function CardHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
      <div>
        <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-slate-200">{title}</h2>
        {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'neutral' }: {
  label: string; value: ReactNode; sub?: ReactNode; tone?: 'neutral' | 'up' | 'risk'
}) {
  const color = tone === 'up' ? 'text-up' : tone === 'risk' ? 'text-risk' : 'text-slate-100'
  return (
    <div className="rounded border border-line bg-base/40 px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`mt-1 font-mono text-xl font-semibold ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] text-muted">{sub}</div>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const ok = status === 'OK' || status === 'ok' || status === 'NORMAL'
  const warn = status.includes('WARMING') || status === 'PRELIMINARY' || status === 'PARTIAL'
  const cls = ok ? 'border-up/40 text-up bg-up/10'
    : warn ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
      : 'border-risk/40 text-risk bg-risk/10'
  return <span className={`rounded border px-2 py-0.5 font-mono text-[10px] tracking-wider ${cls}`}>{status}</span>
}

export function StatePill({ status }: { status: string }) {
  return <span className={`rounded border px-2 py-0.5 font-mono text-[10px] tracking-wider ${statusTone(status)}`}>{status}</span>
}

export function Bar({ value, max = 100, color = '#16A085', height = 'h-1.5' }: {
  value: number | null; max?: number; color?: string; height?: string
}) {
  const pct = value === null ? 0 : Math.max(0, Math.min(100, (Math.abs(value) / max) * 100))
  return <div className={`${height} w-full overflow-hidden rounded bg-base`}>
    <div className="h-full rounded transition-all" style={{ width: `${pct}%`, background: color }} />
  </div>
}

/** Lightweight inline sparkline - no chart library needed for tiny series. */
export function Sparkline({ values, color = '#16A085', width = 140, height = 34, signed = false }: {
  values: (number | null)[]; color?: string; width?: number; height?: number; signed?: boolean
}) {
  const clean = values.filter((v): v is number => v !== null && Number.isFinite(v))
  if (clean.length < 2) return <div className="text-[10px] text-muted">—</div>
  const min = signed ? -100 : Math.min(...clean)
  const max = signed ? 100 : Math.max(...clean)
  const span = max - min || 1
  const pts = clean.map((v, i) => {
    const x = (i / (clean.length - 1)) * width
    const y = height - ((v - min) / span) * height
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function KV({ k, v, tone }: { k: string; v: ReactNode; tone?: string }) {
  return <div className="flex items-baseline justify-between gap-3 py-1 text-xs">
    <span className="text-muted">{k}</span>
    <span className={`font-mono ${tone ?? 'text-slate-200'}`}>{v}</span>
  </div>
}
