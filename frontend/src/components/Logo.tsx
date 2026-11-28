export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/avatar.jpg"
        alt="FISH WAVE INDEX 头像"
        className="h-10 w-10 shrink-0 rounded-lg border border-line object-cover"
      />
      {!compact && (
        <div className="leading-tight">
          <div className="font-mono text-[15px] font-bold tracking-[0.14em] text-slate-100">FISH WAVE INDEX</div>
          <div className="text-[11px] tracking-[0.22em] text-muted">鱼波周期指数 · FWI</div>
        </div>
      )}
    </div>
  )
}
