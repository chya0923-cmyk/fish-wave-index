/** Sleek five-stage cycle arc — the primary visual of FWI. */
export const STAGE_COLORS = ['#3E6A8C', '#4B9EFF', '#16C7A0', '#E8B15A', '#EF6268']
export const STAGE_LABELS = ['冰封期', '蓄势期', '修复期', '扩张期', '过热期']
export const STAGE_EN = ['FROZEN', 'ACCUMULATION', 'RECOVERY', 'EXPANSION', 'OVERHEAT']
export const STAGE_CN: Record<string, string> = {
  FROZEN: '冰封期', ACCUMULATION: '蓄势期', RECOVERY: '修复期', EXPANSION: '扩张期', OVERHEAT: '过热期',
}

export function stageColor(v: number | null): string {
  if (v === null) return '#8795A7'
  const i = Math.min(4, Math.max(0, Math.floor(v / 20)))
  return STAGE_COLORS[i]
}

const CX = 230
const CY = 186
const R = 168

function polar(value: number, radius: number) {
  const a = (180 - value * 1.8) * Math.PI / 180
  return { x: CX + radius * Math.cos(a), y: CY - radius * Math.sin(a) }
}

function arcPath(lo: number, hi: number, radius: number) {
  const s = polar(lo, radius)
  const e = polar(hi, radius)
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`
}

export default function Gauge({ value, stageCn }: { value: number | null; stageCn: string }) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value))
  const active = value === null ? -1 : Math.min(4, Math.max(0, Math.floor(v / 20)))
  const tip = polar(v, R)
  /* Gauge needle: pivots at the arc centre and points outward to the reading,
     ending in a knob on the band. Without it the arc alone never shows where
     the current value actually sits. */
  const rad = (180 - v * 1.8) * Math.PI / 180
  const ux = Math.cos(rad)
  const uy = -Math.sin(rad)
  const nx = -uy
  const ny = ux
  const baseR = 0
  const needleTipR = R - 6
  const hw1 = 4.2
  const hw2 = 1.2
  const needleEnd = { x: CX + ux * needleTipR, y: CY + uy * needleTipR }
  const needle = [
    { x: CX + ux * baseR + nx * hw1, y: CY + uy * baseR + ny * hw1 },
    { x: CX + ux * baseR - nx * hw1, y: CY + uy * baseR - ny * hw1 },
    { x: CX + ux * needleTipR - nx * hw2, y: CY + uy * needleTipR - ny * hw2 },
    { x: CX + ux * needleTipR + nx * hw2, y: CY + uy * needleTipR + ny * hw2 },
  ]
    .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    .join(' ')

  return (
    <div className="w-full">
      <svg
        viewBox="0 0 460 200"
        className="mx-auto block w-full max-w-[560px]"
        role="img"
        aria-label={`鱼波周期温度 ${value ?? '数据不足'}，${stageCn}`}
      >
        <defs>
          <linearGradient id="fwi-stage-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3E6A8C" />
            <stop offset="22%" stopColor="#4B9EFF" />
            <stop offset="45%" stopColor="#16C7A0" />
            <stop offset="70%" stopColor="#E8B15A" />
            <stop offset="100%" stopColor="#EF6268" />
          </linearGradient>
          <filter id="fwi-marker" x="-80%" y="-80%" width="260%" height="260%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={stageColor(value)} floodOpacity="0.55" />
          </filter>
          {/* needle fades out of the pivot and brightens as it reaches the band */}
          <linearGradient id="fwi-needle" gradientUnits="userSpaceOnUse"
            x1={CX} y1={CY} x2={needleEnd.x} y2={needleEnd.y}>
            <stop offset="0%" style={{ stopColor: 'rgb(var(--c-slate-100))', stopOpacity: 0.16 }} />
            <stop offset="55%" style={{ stopColor: 'rgb(var(--c-slate-100))', stopOpacity: 0.55 }} />
            <stop offset="100%" style={{ stopColor: 'rgb(var(--c-slate-100))', stopOpacity: 0.95 }} />
          </linearGradient>
        </defs>

        {/* base track */}
        <path d={arcPath(0, 100, R)} fill="none" stroke="var(--c-elev)" strokeWidth={11} strokeLinecap="round" />

        {/* continuous temperature ramp */}
        <path
          d={arcPath(0, 100, R)}
          fill="none"
          stroke="url(#fwi-stage-grad)"
          strokeWidth={9}
          strokeLinecap="round"
          opacity={value === null ? 0.35 : 0.92}
        />

        {/* stage separators */}
        {[20, 40, 60, 80].map((t) => {
          const a = polar(t, R - 8)
          const b = polar(t, R + 8)
          return (
            <line key={t} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="var(--c-panel)" strokeWidth={2.4} opacity={0.9} />
          )
        })}

        {/* value pointer: needle from the pivot + knob sitting on the band */}
        {value !== null && (
          <g>
            <polygon points={needle} fill="url(#fwi-needle)" />
            <circle cx={CX} cy={CY} r={5.2} fill="rgb(var(--c-slate-100))" opacity={0.32} />
            <g filter="url(#fwi-marker)">
              <circle cx={tip.x} cy={tip.y} r={7.4} fill="#FFFFFF"
                stroke={stageColor(value)} strokeWidth={3.2} />
            </g>
          </g>
        )}
      </svg>

      <div className="mt-2 grid grid-cols-5 gap-1">
        {STAGE_LABELS.map((label, i) => {
          const on = i === active
          return (
            <div key={label} className="flex flex-col items-center gap-0.5 text-center">
              <span className="flex items-center gap-1">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full transition-all"
                  style={{ background: STAGE_COLORS[i], opacity: on ? 1 : 0.45, transform: on ? 'scale(1.3)' : 'scale(1)' }}
                />
                <span
                  className={`text-[10.5px] transition-colors sm:text-[11.5px] ${on ? 'font-medium' : 'text-muted'}`}
                  style={on ? { color: STAGE_COLORS[i] } : undefined}
                >
                  {label}
                </span>
              </span>
              <span className={`num text-[9.5px] sm:text-[10px] ${on ? 'text-muted' : 'text-dim'}`}>{i * 20}–{(i + 1) * 20}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
