import type { ReactNode } from 'react'

/** Consistent page header: small english eyebrow, chinese title, one-line sub. */
export default function PageHeader({ title, en, sub, right }: {
  title: string
  en?: string
  sub?: ReactNode
  right?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {en && <div className="eyebrow">{en}</div>}
        <h1 className="page-title mt-1">{title}</h1>
        {sub && <p className="mt-1 text-[12px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}
