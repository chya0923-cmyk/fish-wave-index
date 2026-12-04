export default function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="avatar.jpg"
        alt="FISH WAVE INDEX 头像"
        className="h-9 w-9 shrink-0 rounded-[11px] object-cover ring-1 ring-line"
      />
      {!compact && (
        <div className="leading-none">
          <div className="text-[13.5px] font-semibold tracking-tight text-slate-100">鱼波周期指数</div>
          <div className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.2em] text-dim">FISH WAVE INDEX</div>
        </div>
      )}
    </div>
  )
}
