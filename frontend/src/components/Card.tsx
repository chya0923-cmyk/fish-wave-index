import type { ReactNode } from 'react'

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
  const ok = status === 'OK' || status === 'ok'
  const warn = status.includes('WARMING') || status === 'PRELIMINARY'
  const cls = ok ? 'border-up/40 text-up bg-up/10'
    : warn ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
      : 'border-risk/40 text-risk bg-risk/10'
  return <span className={`rounded border px-2 py-0.5 font-mono text-[10px] tracking-wider ${cls}`}>{status}</span>
}
