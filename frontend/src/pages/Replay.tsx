import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useHistory, useBacktest, useLatest, useData } from '../hooks/useData'
import { api } from '../services/api'
import { Card, CardHeader, Stat, Bar } from '../components/Card'
import PageHeader from '../components/PageHeader'
import FwiChart from '../charts/FwiChart'
import { stageColor, STAGE_CN } from '../components/Gauge'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { FactorKey, HistoryRow } from '../types'

const FACTOR_ORDER: FactorKey[] = ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation']
const FACTOR_CN: Record<FactorKey, string> = { trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' }
const WEIGHTS: Record<FactorKey, number> = { trend: .25, breadth: .20, spot_flow: .20, leverage: .15, valuation: .20 }

export default function Replay() {
  const { data: history } = useHistory()
  const { data: backtest } = useBacktest()
  const { data: latest } = useLatest()
  const rows = history?.rows ?? []
  const [date, setDate] = useState<string>('')

  const selected = useMemo<HistoryRow | null>(() => {
    if (!rows.length) return null
    if (date) return rows.find((r) => r.date === date) ?? rows[rows.length - 1]
    // Default to ~4 months back so the forward 7/30/90d outcomes are populated.
    const start = rows.length > 130 ? rows.length - 121 : rows.length - 1
    return rows[start]
  }, [date, rows])

  const idx = selected ? Math.max(0, rows.findIndex((r) => r.date === selected.date)) : 0
  const present = selected ? FACTOR_ORDER.filter((k) => selected[k] !== null && selected[k] !== undefined) : []
  const weightCoverage = present.reduce((s, k) => s + WEIGHTS[k], 0)

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="历史回放"
        en="CYCLE REPLAY"
        sub="拖动时间轴，查看任意历史日期的周期状态与事后表现"
        right={
          <input type="date" value={selected?.date ?? ''} min={rows[0]?.date} max={rows[rows.length - 1]?.date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-full border border-line/80 bg-panel px-3 py-1.5 text-[11.5px] text-slate-200 outline-none focus:border-up/60" />
        }
      />

      {!selected ? (
        <div className="surface p-12 text-center text-[12px] text-dim">暂无历史数据</div>
      ) : (
        <>
          <Card>
            <div className="px-4 pt-4 sm:px-5">
              <div className="flex items-center justify-between text-[10px] text-dim">
                <span className="num">{rows[0]?.date}</span>
                <span className="rounded-full border border-up/30 bg-up/10 px-2.5 py-0.5 num text-[10.5px] text-up">{selected.date}</span>
                <span className="num">{rows[rows.length - 1]?.date}</span>
              </div>
              <input
                type="range" min={0} max={Math.max(0, rows.length - 1)} value={idx}
                onChange={(e) => setDate(rows[Number(e.target.value)]?.date ?? '')}
                aria-label="选择历史日期"
                className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-elev"
                style={{ accentColor: 'rgb(var(--c-up))' }}
              />
            </div>
            <div className="px-1 pb-1 pt-1 sm:px-2">
              <FwiChart rows={rows} days="all" highlight={selected.date} height={240} />
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="当日 FWI" value={fmtNum(selected.fwi)} sub={STAGE_CN[selected.stage] ?? selected.stage} />
            <Stat label="当日 CM" value={fmtNum(selected.cm)} sub="周期动能" />
            <Stat label="当日 FRI" value={fmtNum(selected.fri)} sub="风险指数" tone="risk" />
            <Stat label="BTC 价格" value={fmtMoney(selected.btc_price)} sub="当日收盘" />
            <Stat label="有效因子" value={`${present.length}/5`} sub={present.map((k) => FACTOR_CN[k]).join('、')} />
            <Stat label="权重覆盖" value={`${(weightCoverage * 100).toFixed(0)}%`} sub="按已保存读数" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="当日五因子" sub={`${selected.date} · 当时已保存值`} />
              <div className="space-y-3 p-4 sm:p-5">
                {FACTOR_ORDER.map((k) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="w-[68px] shrink-0 text-[11.5px] text-muted">{FACTOR_CN[k]}</span>
                    <div className="flex-1"><Bar value={selected[k] ?? null} color={stageColor(selected[k] ?? null)} /></div>
                    <span className="num w-11 shrink-0 text-right text-[12.5px] text-slate-200">{fmtNum(selected[k])}</span>
                    <span className="num w-8 shrink-0 text-right text-[9px] text-dim">{(WEIGHTS[k] * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="随后市场表现" sub="事后结果，非当日可得信息" />
              <div className="grid grid-cols-3 gap-2.5 p-4 sm:p-5">
                {[7, 30, 90].map((d) => {
                  const v = selected[`fwd_${d}d_pct` as keyof HistoryRow] as number | null | undefined
                  return <Stat key={d} label={`未来 ${d} 日`} value={v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v)}%`}
                    sub={v === null || v === undefined ? '数据不足' : 'BTC 收益'}
                    tone={v !== null && v !== undefined && v > 0 ? 'up' : v !== null && v !== undefined && v < 0 ? 'risk' : 'neutral'} />
                })}
              </div>
              <div className="border-t border-line/70 p-4">
                <SnapshotPanel date={selected.date} />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="历史回测概要" sub={`${backtest?.status ?? '—'} · 完整结果见周期分析`}
              right={<Link to="/cycle" className="text-[10.5px] text-up/90 hover:text-up">回测验证 →</Link>} />
            {backtest && backtest.status !== 'DATA INSUFFICIENT' ? (
              <div className="space-y-4 p-4 sm:p-5">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <Stat label="样本量" value={backtest.sample_size} sub="交易日" />
                  <Stat label="30D BTC 持有" value={`${fmtNum((backtest.horizons?.['30d']?.btc_buy_hold as Record<string, number>)?.mean_return_pct)}%`} sub="基准" />
                  <Stat label="30D FWI 策略" value={`${fmtNum((backtest.horizons?.['30d']?.fwi_staged_strategy as Record<string, number>)?.mean_return_pct)}%`} sub="分阶段仓位" tone="up" />
                  <Stat label="样本外区间" value={backtest.oos?.rows ?? backtest.split?.oos?.rows ?? '—'} sub={`${backtest.oos?.start ?? backtest.split?.oos?.start ?? ''} → ${backtest.oos?.end ?? backtest.split?.oos?.end ?? ''}`} />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-[12px]">
                    <thead className="border-b border-line/70 text-[10px] uppercase text-dim"><tr><th className="px-3 py-2.5">周期阶段</th><th className="px-3 py-2.5 text-right">7D</th><th className="px-3 py-2.5 text-right">30D</th><th className="px-3 py-2.5 text-right">胜率</th><th className="px-3 py-2.5 text-right">样本</th></tr></thead>
                    <tbody>
                      {Object.entries(backtest.by_stage ?? {}).map(([stage, hs]) => {
                        const m = (hs['30d'] ?? {}) as Record<string, number>
                        return <tr key={stage} className="border-b border-line/40">
                          <td className="px-3 py-2.5 num text-slate-200">{stage}</td>
                          <td className="px-3 py-2.5 text-right num">{fmtNum(((hs['7d'] as Record<string, number>)?.mean_return_pct ?? 0))}%</td>
                          <td className={`px-3 py-2.5 text-right num ${deltaTone(m.mean_return_pct ?? 0)}`}>{fmtNum(m.mean_return_pct)}%</td>
                          <td className="px-3 py-2.5 text-right num">{fmtNum(m.win_rate_pct, 1)}%</td>
                          <td className="px-3 py-2.5 text-right num text-dim">{m.count ?? 0}</td>
                        </tr>
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="text-[10px] leading-relaxed text-amber/80">{backtest.disclaimer}</div>
              </div>
            ) : <div className="p-8 text-center text-[12px] text-dim">历史样本不足，不宣称预测准确率</div>}
          </Card>

          <details className="rounded-xl border border-line/60 bg-elev/20 px-4 py-3 text-[10.5px] leading-relaxed text-muted">
            <summary className="cursor-pointer list-none text-slate-300">数据口径</summary>
            <div className="mt-2 space-y-1">
              <div>· 回放读数为当日已发布值，未被后续运行覆盖；未来 7/30/90 日收益仅用于事后校验。</div>
              <div>· 当前平台 {latest?.model_version ?? 'FWI-2.0.0'}，公式 {selected.formula_version ?? 'FWI-1.0.0'} 未变。</div>
              <div>· 历史采用合并保护与年度分片，周线/月线由日线聚合。</div>
            </div>
          </details>
        </>
      )}
    </div>
  )
}

function SnapshotPanel({ date }: { date: string }) {
  const { data, error, loading } = useData(() => api.snapshot('daily', date), [date])
  if (loading) return <div className="text-[10px] text-dim">检查快照…</div>
  if (error || !data) return (
    <div className="rounded-lg border border-line/60 bg-elev/25 p-3 text-[10px] leading-relaxed text-muted">
      该日期无独立日线快照；读数已保存在历史合并视图与年度分片中，均为当时已发布值。
    </div>
  )
  return (
    <div className="rounded-lg border border-up/25 bg-up/[0.06] p-3 text-[10px] leading-relaxed text-slate-300">
      存在当日正式快照 · FWI {fmtNum(data.fwi.value)} · {data.fwi.stage.cn} · 公式 {data.formula_version ?? 'FWI-1.0.0'}
    </div>
  )
}
