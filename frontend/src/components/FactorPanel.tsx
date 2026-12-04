import { useState } from 'react'
import { Bar } from './Card'
import { stageColor } from './Gauge'
import { fmtNum, deltaTone } from '../utils/format'
import type { FactorKey, Latest } from '../types'

const ORDER: FactorKey[] = ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation']

/** Five-factor structure with sub-indicator drill-down (research detail). */
export default function FactorPanel({ latest }: { latest: Latest }) {
  const [active, setActive] = useState<FactorKey | null>(null)

  return (
    <div className="surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-[12.5px] font-medium text-slate-100">五因子结构</h2>
          <p className="mt-0.5 text-[11px] text-muted">贡献 = 有效权重 × 因子分数 · 点击查看子指标</p>
        </div>
        <span className="num text-[11px] text-dim">{latest.fwi.valid_factors.length} / 5 有效</span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-5">
        {ORDER.map((key) => {
          const f = latest.factors[key]
          if (!f) return null
          const on = active === key
          return (
            <button
              key={key}
              onClick={() => setActive(on ? null : key)}
              className={`rounded-xl border p-3.5 text-left transition-colors ${
                on ? 'border-up/50 bg-up/[0.06]' : 'border-line/60 bg-elev/30 hover:border-line'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-slate-200">{f.name}</span>
                <span className={`h-1.5 w-1.5 rounded-full ${f.score === null ? 'bg-risk/70' : 'bg-up/60'}`} />
              </div>
              <div className="mt-2.5 num text-[27px] font-medium leading-none" style={{ color: stageColor(f.score) }}>
                {f.score ?? '—'}
              </div>
              <div className="mt-2.5"><Bar value={f.score} color={stageColor(f.score)} /></div>
              <div className="mt-3 space-y-1 text-[10.5px]">
                <div className="flex justify-between"><span className="text-dim">权重</span><span className="num text-muted">{(f.weight * 100).toFixed(0)}%</span></div>
                <div className="flex justify-between"><span className="text-dim">7D</span><span className={`num ${deltaTone(f.change_7d ?? 0)}`}>{f.change_7d === null ? '—' : `${f.change_7d > 0 ? '+' : ''}${f.change_7d}`}</span></div>
                <div className="flex justify-between"><span className="text-dim">贡献</span><span className="num text-slate-300">{f.contribution === null ? '—' : fmtNum(f.contribution, 2)}</span></div>
              </div>
            </button>
          )
        })}
      </div>

      {active && latest.factors[active] && (
        <div className="border-t border-line/70 px-4 py-4 sm:px-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] text-slate-200">{latest.factors[active].name} · 子指标</span>
            <span className="text-[10px] text-dim">原始值 / 标准化分数 / 权重</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(latest.factors[active].sub_indicators).map(([code, s]) => (
              <div key={code} className="rounded-lg border border-line/60 bg-elev/30 px-3 py-2.5">
                <div className="flex justify-between text-[10px]">
                  <span className="num text-up/90">{code}</span>
                  <span className="num text-dim">w={s.weight.toFixed(2)}</span>
                </div>
                <div className="num mt-1 text-[16px] text-slate-100">{s.score_latest === null ? '—' : fmtNum(s.score_latest)}</div>
                <div className="num text-[9.5px] text-dim">raw {s.raw_latest === null ? '—' : fmtNum(s.raw_latest, 4)}</div>
              </div>
            ))}
          </div>
          {Object.keys(latest.factors[active].proxy_notes).length > 0 && (
            <div className="mt-3 space-y-1 text-[10px] leading-relaxed text-amber/80">
              {Object.entries(latest.factors[active].proxy_notes).map(([k, v]) => <div key={k}>· {k}：{v}</div>)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
