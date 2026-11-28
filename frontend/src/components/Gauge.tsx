/** Large semi-circular cycle gauge - the primary visual of FWI 2.0. */
import { fmtNum } from '../utils/format'

export const STAGE_COLORS = ['#2F5D8A', '#4A90D9', '#16A085', '#2FB57A', '#E05A5A']
export const STAGE_LABELS = ['冰封期', '蓄势期', '修复期', '扩张期', '过热期']

export function stageColor(v: number | null): string {
  if (v === null) return '#7A8899'
  const i = Math.min(4, Math.max(0, Math.floor(v / 20)))
  return STAGE_COLORS[i]
}

const CX = 210, CY = 210, R = 162

function polar(value: number, radius: number) {
  const a = (180 - value * 1.8) * Math.PI / 180
  return { x: CX + radius * Math.cos(a), y: CY - radius * Math.sin(a) }
}

function arcPath(lo: number, hi: number, radius: number) {
  const s = polar(lo + 0.8, radius)
  const e = polar(hi - 0.8, radius)
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`
}

export default function Gauge({ value, stageCn }: { value: number | null; stageCn: string }) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value))
  const needleA = polar(v, 138)
  const needleB = polar(v, 42)
  const active = value === null ? -1 : Math.min(4, Math.max(0, Math.floor(v / 20)))

  return (
    <div className="w-full">
      <svg viewBox="0 0 420 244" className="mx-auto block w-full max-w-[460px]" role="img"
        aria-label={`鱼波周期温度 ${value ?? '数据不足'}，${stageCn}`}>
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* track */}
        <path d={arcPath(0, 100, R)} fill="none" stroke="var(--chart-split)" strokeWidth={26} strokeLinecap="butt" />
        {/* five regime arcs */}
        {STAGE_COLORS.map((c, i) => (
          <path key={i} d={arcPath(i * 20, (i + 1) * 20, R)} fill="none" stroke={c}
            strokeWidth={i === active ? 26 : 22} strokeLinecap="butt"
            opacity={value === null ? 0.35 : (i === active ? 1 : 0.62)} />
        ))}
        {/* tick marks + labels */}
        {[0, 20, 40, 60, 80, 100].map((t) => {
          const a = polar(t, R + 15), b = polar(t, R - 15), lab = polar(t, R + 32)
          return (
            <g key={t}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--c-line)" strokeWidth="1.4" />
              <text x={lab.x} y={lab.y + 3} textAnchor="middle" fontSize="10"
                fontFamily="JetBrains Mono, monospace" fill="var(--chart-axis)">{t}</text>
            </g>
          )
        })}
        {/* needle */}
        {value !== null && (
          <g filter="url(#glow)">
            <line x1={needleB.x} y1={needleB.y} x2={needleA.x} y2={needleA.y}
              stroke="var(--chart-text)" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx={needleA.x} cy={needleA.y} r="4.2" fill="var(--chart-text)" />
            <circle cx={CX} cy={CY} r="6" fill="var(--c-panel)" stroke="var(--c-line)" strokeWidth="2" />
          </g>
        )}
        {/* centre readout */}
        <text x={CX} y={152} textAnchor="middle" fontSize="52" fontWeight="700"
          fontFamily="JetBrains Mono, monospace" fill={stageColor(value)}>
          {value === null ? '—' : fmtNum(value, 1)}
        </text>
        <text x={CX} y={178} textAnchor="middle" fontSize="13" letterSpacing="2" fill="var(--chart-text)">
          {stageCn}
        </text>
        <text x={CX} y={198} textAnchor="middle" fontSize="10"
          fontFamily="JetBrains Mono, monospace" fill="var(--chart-axis)">FWI · 周期温度 / 100</text>
      </svg>
      <div className="mt-1 grid grid-cols-5 gap-1 px-1">
        {STAGE_LABELS.map((label, i) => (
          <div key={label} className={`rounded border px-1 py-1.5 text-center text-[10px] transition-colors ${
            i === active ? 'border-slate-400/40 bg-white/5 text-slate-100' : 'border-line text-muted'}`}>
            <span className="mr-1 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: STAGE_COLORS[i] }} />
            <span className="align-middle">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
