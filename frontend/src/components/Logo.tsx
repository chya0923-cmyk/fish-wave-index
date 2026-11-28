export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 48 48" className="h-9 w-9 shrink-0" aria-label="Fish Wave Index logo">
        <rect width="48" height="48" rx="8" fill="#121923" stroke="#1E2937" />
        <path d="M5 24c6-9 13-9 19 0s13 9 19 0" fill="none" stroke="#16A085" strokeWidth="3" strokeLinecap="round" />
        <path d="M29 16l9 8-9 8" fill="none" stroke="#16A085" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && (
        <div className="leading-tight">
          <div className="font-mono text-[15px] font-bold tracking-[0.14em] text-slate-100">FISH WAVE INDEX</div>
          <div className="text-[11px] tracking-[0.22em] text-muted">鱼波周期指数 · FWI</div>
        </div>
      )}
    </div>
  )
}
