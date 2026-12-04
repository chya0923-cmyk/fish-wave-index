import type { ReactNode } from 'react'
import { statusTone } from './Layout'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`surface ${className}`}>{children}</section>
}

export function CardHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <h2 className="text-[12.5px] font-medium tracking-wide text-slate-100">{title}</h2>
        {sub && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

export function Stat({ label, value, sub, tone = 'neutral', dense = false }: {
  label: string; value: ReactNode; sub?: ReactNode; tone?: 'neutral' | 'up' | 'risk'
  /** Smaller value type — for two-number figures that would otherwise wrap. */
  dense?: boolean
}) {
  const color = tone === 'up' ? 'text-up' : tone === 'risk' ? 'text-risk' : 'text-slate-100'
  return (
    <div className="rounded-xl border border-line/60 bg-elev/40 px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.12em] text-dim">{label}</div>
      <div className={`num mt-1 font-medium ${color} ${dense ? 'text-[14px] leading-[1.45] sm:text-[16px]' : 'text-[19px]'}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] leading-relaxed text-muted">{sub}</div>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const ok = status === 'OK' || status === 'ok' || status === 'NORMAL'
  const warn = status.includes('WARMING') || status === 'PRELIMINARY' || status === 'PARTIAL'
  const cls = ok ? 'border-up/30 text-up bg-up/10'
    : warn ? 'border-amber/30 text-amber bg-amber/10'
      : 'border-risk/30 text-risk bg-risk/10'
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] tracking-wider ${cls}`}>{status}</span>
}

export function StatePill({ status }: { status: string }) {
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[9.5px] tracking-wider ${statusTone(status)}`}>{status}</span>
}

export function Bar({ value, max = 100, color = '#16C7A0', height = 'h-1.5' }: {
  value: number | null; max?: number; color?: string; height?: string
}) {
  const pct = value === null ? 0 : Math.max(0, Math.min(100, (Math.abs(value) / max) * 100))
  return (
    <div className={`${height} w-full overflow-hidden rounded-full bg-elev`}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

/** Lightweight inline sparkline - no chart library needed for tiny series. */
export function Sparkline({ values, color = '#16C7A0', width = 140, height = 34, signed = false }: {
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
  const area = `0,${height} ${pts} ${width},${height}`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={area} fill={color} opacity="0.08" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function KV({ k, v, tone }: { k: string; v: ReactNode; tone?: string }) {
  return <div className="flex items-baseline justify-between gap-3 py-1 text-xs">
    <span className="text-muted">{k}</span>
    <span className={`num ${tone ?? 'text-slate-200'}`}>{v}</span>
  </div>
}
