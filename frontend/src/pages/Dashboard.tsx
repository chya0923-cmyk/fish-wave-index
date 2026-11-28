import { useState } from 'react'
import { useLatest, useHistory } from '../hooks/useData'
import { Card, CardHeader, Stat, StatusBadge } from '../components/Card'
import FwiChart from '../charts/FwiChart'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { FactorKey } from '../types'

const RANGES = [{ label: '30D', n: 30 }, { label: '90D', n: 90 }, { label: '180D', n: 180 }, { label: '1Y', n: 365 }, { label: 'ALL', n: 'all' as const }]
const FACTOR_ORDER: FactorKey[] = ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation']

export default function Dashboard() {
  const { data: latest, error } = useLatest()
  const { data: history } = useHistory()
  const [range, setRange] = useState<number | 'all'>(90)

  if (error) return <div className="rounded border border-risk/40 bg-risk/5 p-6 text-risk">数据加载失败：{error}<div className="mt-2 text-muted">请确认 GitHub Actions 已运行并生成 public/data/*.json。</div></div>
  if (!latest) return <div className="py-20 text-center font-mono text-muted">LOADING DATA...</div>

  const { fwi, cm, fri } = latest
  const insufficient = fwi.value === null

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-wide text-slate-100">鱼波周期指数 <span className="font-mono text-sm text-muted">/ DASHBOARD</span></h1>
          <p className="mt-1 text-xs text-muted">最新数据 {new Date(latest.as_of).toLocaleString('zh-CN', { hour12: false })} · {latest.model_version}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span className="rounded border border-line px-2 py-1">D 日线</span>
          <span className="rounded border border-line px-1 py-1 opacity-40">W 周线</span>
          <span className="rounded border border-line px-1 py-1 opacity-40">M 月线</span>
          <StatusBadge status={fwi.status} />
        </div>
      </div>

      {/* Core FWI */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1 p-6">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted">FWI · 周期温度</div>
          <div className="mt-2 flex items-end gap-3">
            <span className="font-mono text-7xl font-bold leading-none text-up">{insufficient ? '—' : fwi.value}</span>
            <span className="mb-2 font-mono text-sm text-muted">/ 100</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="rounded border border-line px-3 py-1 text-sm text-slate-200">{fwi.stage.cn} <span className="font-mono text-[10px] text-muted">{fwi.stage.en}</span></span>
            <span className={`font-mono text-xs ${deltaTone(fwi.direction.change_28d ?? 0)}`}>{fwi.direction.cn} {fwi.direction.change_28d !== undefined ? `${fwi.direction.change_28d > 0 ? '+' : ''}${fwi.direction.change_28d}` : ''}</span>
          </div>
          <div className="mt-5 space-y-2">
            <div className="flex justify-between text-xs"><span className="text-muted">24H 变化</span><span className={`font-mono ${deltaTone(fwi.change_24h ?? 0)}`}>{fwi.change_24h === null ? '—' : `${fwi.change_24h > 0 ? '+' : ''}${fwi.change_24h}`}</span></div>
            <div className="flex justify-between text-xs"><span className="text-muted">7D 变化</span><span className={`font-mono ${deltaTone(fwi.change_7d ?? 0)}`}>{fwi.change_7d === null ? '—' : `${fwi.change_7d > 0 ? '+' : ''}${fwi.change_7d}`}</span></div>
            <div className="flex justify-between text-xs"><span className="text-muted">权重覆盖</span><span className="font-mono text-slate-300">{fwi.coverage_ratio === null ? '—' : `${(fwi.coverage_ratio * 100).toFixed(0)}%`}</span></div>
          </div>
          <div className="mt-5 h-2 overflow-hidden rounded bg-base">
            <div className="h-full bg-up transition-all" style={{ width: `${fwi.value ?? 0}%` }} />
          </div>
        </Card>

        <Card className="p-6">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted">三大核心指数</div>
          <div className="mt-6 space-y-6">
            <CoreMetric label="FWI 周期温度" value={fwi.value} max={100} color="#16A085" desc="市场所处周期位置" />
            <CoreMetric label="CM 周期动能" value={cm.value} max={100} signed color="#4A90D9" desc="周期改善 / 恶化方向" />
            <CoreMetric label="FRI 风险指数" value={fri.value} max={100} color="#E05A5A" desc="杠杆 · 波动 · 回撤 · 流动性" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted">市场概况</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label="BTC" value={fmtMoney(latest.market.btc.price)} sub={<span className={deltaTone(latest.market.btc.change_24h_pct ?? 0)}>{fmtNum(latest.market.btc.change_24h_pct, 2)}%</span>} />
            <Stat label="ETH" value={fmtMoney(latest.market.eth.price)} sub={<span className={deltaTone(latest.market.eth.change_24h_pct ?? 0)}>{fmtNum(latest.market.eth.change_24h_pct, 2)}%</span>} />
            <Stat label="总市值" value={fmtMoney(latest.market.global.market_cap_usd)} sub="CoinPaprika" />
            <Stat label="24H 成交量" value={fmtMoney(latest.market.global.volume_24h_usd)} sub="CoinPaprika" />
            <Stat label="BTC 占比" value={fmtNum(latest.market.global.btc_dominance, 2)} sub="DOMINANCE" />
            <Stat label="数据来源" value={latest.market.btc.source ?? '—'} sub="现货行情" />
          </div>
        </Card>
      </div>

      {/* Five factors */}
      <Card>
        <CardHeader title="五大因子 / FACTORS" sub="分数来自 Python 后端；贡献 = 分数 × 权重" />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {FACTOR_ORDER.map((key) => {
            const f = latest.factors[key]
            if (!f) return null
            return (
              <div key={key} className="rounded border border-line bg-base/40 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-200">{f.name}</span>
                  <StatusBadge status={f.status} />
                </div>
                <div className="mt-3 font-mono text-3xl font-semibold text-slate-100">{f.score ?? '—'}</div>
                <div className="mt-2 h-1.5 overflow-hidden rounded bg-line"><div className="h-full bg-neutral" style={{ width: `${f.score ?? 0}%` }} /></div>
                <div className="mt-3 space-y-1 text-[10px] text-muted">
                  <div className="flex justify-between"><span>7D 变化</span><span className="font-mono">{f.change_7d === null ? '—' : `${f.change_7d > 0 ? '+' : ''}${f.change_7d}`}</span></div>
                  <div className="flex justify-between"><span>权重</span><span className="font-mono">{(f.weight * 100).toFixed(0)}%</span></div>
                  <div className="flex justify-between"><span>贡献</span><span className="font-mono text-up">{f.contribution === null ? '—' : f.contribution}</span></div>
                  <div className="flex justify-between"><span>覆盖</span><span className="font-mono">{f.coverage === null ? '—' : `${(f.coverage * 100).toFixed(0)}%`}</span></div>
                </div>
                <div className="mt-3 border-t border-line pt-2 font-mono text-[9px] text-muted">{f.sources.join(' · ')}</div>
                {Object.keys(f.proxy_notes).length > 0 && <div className="mt-1 text-[9px] text-amber-500/80">含代理指标 · 见数据来源页</div>}
              </div>
            )
          })}
        </div>
      </Card>

      {/* History */}
      <Card>
        <CardHeader title="周期历史走势 / CYCLE HISTORY"
          sub={insufficient ? '数据不足，不生成指数读数' : `${history?.count ?? 0} 个交易日快照`}
          right={<div className="flex gap-1">{RANGES.map((r) => (
            <button key={r.label} onClick={() => setRange(r.n)}
              className={`rounded border px-2 py-1 font-mono text-[10px] ${range === r.n ? 'border-up/50 bg-up/10 text-up' : 'border-line text-muted hover:text-slate-200'}`}>{r.label}</button>
          ))}</div>} />
        <div className="p-2">
          {history && history.rows.length > 0 ? <FwiChart rows={history.rows} days={range} /> : <div className="py-24 text-center font-mono text-muted">NO HISTORY DATA</div>}
        </div>
      </Card>

      <div className="rounded border border-line bg-panel/50 p-4 text-[11px] leading-relaxed text-muted">
        <span className="font-mono text-slate-400">NOTE</span> · {fwi.warning} 所有指数由 Python 引擎按 3 年滚动历史百分位计算，前端仅展示结果。
        CM/FRI 中的流动性指标为公开成交深度代理，不是链上真实流动性。
      </div>
    </div>
  )
}

function CoreMetric({ label, value, max, signed, color, desc }: { label: string; value: number | null; max: number; signed?: boolean; color: string; desc: string }) {
  const pct = value === null ? 0 : Math.min(100, Math.abs(value) / max * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between"><span className="text-xs text-slate-300">{label}</span><StatusBadge status={value === null ? 'DATA INSUFFICIENT' : 'OK'} /></div>
      <div className="mt-2 font-mono text-4xl font-semibold" style={{ color }}>{value === null ? '—' : `${value > 0 && signed ? '+' : ''}${value}`}</div>
      <div className="mt-2 relative h-1.5 overflow-hidden rounded bg-base">
        {signed && <div className="absolute left-1/2 top-0 h-full w-px bg-line" />}
        <div className="h-full transition-all" style={{ width: `${signed ? pct / 2 : pct}%`, background: color, marginLeft: signed && value !== null && value < 0 ? `${50 - pct / 2}%` : undefined }} />
      </div>
      <div className="mt-1 text-[10px] text-muted">{desc}</div>
    </div>
  )
}
