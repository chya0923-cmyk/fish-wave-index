import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useHistory, useBacktest, useDataStatus, useLatest } from '../hooks/useData'
import { api } from '../services/api'
import { useData } from '../hooks/useData'
import { Card, CardHeader, Stat, StatePill } from '../components/Card'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { FactorKey, HistoryRow } from '../types'

const FACTOR_ORDER: FactorKey[] = ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation']
const FACTOR_CN: Record<FactorKey, string> = { trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' }
const WEIGHTS: Record<FactorKey, number> = { trend: .25, breadth: .20, spot_flow: .20, leverage: .15, valuation: .20 }

export default function Replay() {
  const { data: history } = useHistory()
  const { data: backtest } = useBacktest()
  const { data: status } = useDataStatus()
  const { data: latest } = useLatest()
  const rows = history?.rows ?? []
  const [date, setDate] = useState<string>('')

  const selected = useMemo<HistoryRow | null>(() => {
    if (!rows.length) return null
    return date ? rows.find((r) => r.date === date) ?? rows[rows.length - 1] : rows[rows.length - 1]
  }, [date, rows])

  const present = selected ? FACTOR_ORDER.filter((k) => selected[k] !== null && selected[k] !== undefined) : []
  const weightCoverage = present.reduce((s, k) => s + WEIGHTS[k], 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">历史回放 <span className="font-mono text-sm text-muted">/ CYCLE REPLAY</span></h1>
          <p className="mt-1 text-xs text-muted">选择任意有完整历史数据的日期 · 严格区分「当时已保存读数」与「事后研究结果」</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-muted">历史日期</label>
          <input type="date" value={selected?.date ?? ''} min={rows[0]?.date} max={rows[rows.length - 1]?.date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded border border-line bg-panel px-3 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-up" />
        </div>
      </div>

      {!selected ? (
        <div className="rounded border border-line bg-panel p-12 text-center font-mono text-muted">NO HISTORY DATA</div>
      ) : (
        <>
          <Card className="p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded border border-up/30 bg-up/5 p-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-up">当时真实保存的历史快照</div>
                <div className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  下方 FWI / CM / FRI / 五因子均取自 <span className="font-mono">history.json</span> 中 {selected.date} 当日已发布读数，
                  公式版本 <span className="font-mono">{selected.formula_version ?? 'FWI-1.0.0'}</span>，未被后续运行覆盖。
                </div>
              </div>
              <div className="rounded border border-line bg-base/30 p-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted">研究结果（事后）</div>
                <div className="mt-1 text-[11px] leading-relaxed text-muted">
                  未来 7 / 30 / 90 日收益与最大回撤是当日不可得的事后结果，仅用于研究校验，
                  不参与当日指数判断。平台 {latest?.model_version ?? 'FWI-2.0.0'} 未重算历史。
                </div>
              </div>
              <div className="rounded border border-neutral/30 bg-neutral/5 p-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-neutral">数据口径</div>
                <div className="mt-1 text-[11px] leading-relaxed text-muted">
                  {history?.history_preserved ? '历史读数采用合并保护' : '历史读数'} ·
                  保留年度分片 · 显示实际数据时间而非定时触发时间。
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="当日 FWI" value={fmtNum(selected.fwi)} sub={selected.stage} />
            <Stat label="当日 CM" value={fmtNum(selected.cm)} sub="周期动能" />
            <Stat label="当日 FRI" value={fmtNum(selected.fri)} sub="风险指数" tone="risk" />
            <Stat label="BTC 价格" value={fmtMoney(selected.btc_price)} sub="当日收盘" />
            <Stat label="当时有效因子" value={`${present.length} / 5`} sub={present.map((k) => FACTOR_CN[k]).join('、')} />
            <Stat label="推断权重覆盖率" value={`${(weightCoverage * 100).toFixed(0)}%`} sub="按已保存读数推断，非精确子指标覆盖率" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="当日五因子读数" sub={`${selected.date} · 当时已保存值，非重算`} />
              <div className="space-y-3 p-4">
                {FACTOR_ORDER.map((k) => (
                  <div key={k} className="flex items-center gap-3">
                    <span className="w-20 text-[11px] text-muted">{FACTOR_CN[k]}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-base">
                      <div className="h-full bg-neutral" style={{ width: `${selected[k] ?? 0}%` }} />
                    </div>
                    <span className="w-14 text-right font-mono text-sm text-slate-200">{fmtNum(selected[k])}</span>
                    <span className="w-10 text-right font-mono text-[9px] text-muted">{(WEIGHTS[k] * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-line px-4 py-3 text-[10px] text-muted">
                模型公式 {selected.formula_version ?? 'FWI-1.0.0'} · 当前平台 {latest?.model_version ?? 'FWI-2.0.0'}（公式未变）
              </div>
            </Card>
            <Card>
              <CardHeader title="随后真实市场表现" sub="OUT-OF-SAMPLE OUTCOMES · 事后结果，非当日可得信息" />
              <div className="grid grid-cols-3 gap-3 p-4">
                {[7, 30, 90].map((d) => {
                  const v = selected[`fwd_${d}d_pct` as keyof HistoryRow] as number | null | undefined
                  return <Stat key={d} label={`未来 ${d} 日`} value={v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v)}%`}
                    sub={v === null || v === undefined ? '数据不足' : 'BTC 收益'}
                    tone={v !== null && v !== undefined && v > 0 ? 'up' : v !== null && v !== undefined && v < 0 ? 'risk' : 'neutral'} />
                })}
              </div>
              <div className="border-t border-line p-4">
                <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted">正式快照文件</div>
                <SnapshotPanel date={selected.date} />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="历史回测概要" sub={`${backtest?.status ?? '—'} · 完整分区间与 Walk-forward 结果见周期分析页`}
              right={<Link to="/cycle" className="font-mono text-[10px] text-up hover:underline">打开回测验证 →</Link>} />
            {backtest && backtest.status !== 'DATA INSUFFICIENT' ? (
              <div className="space-y-4 p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="样本量" value={backtest.sample_size} sub="交易日" />
                  <Stat label="30D BTC 持有均值" value={`${fmtNum((backtest.horizons?.['30d']?.btc_buy_hold as Record<string, number>)?.mean_return_pct)}%`} sub="基准" />
                  <Stat label="30D FWI 策略均值" value={`${fmtNum((backtest.horizons?.['30d']?.fwi_staged_strategy as Record<string, number>)?.mean_return_pct)}%`} sub="分阶段仓位" tone="up" />
                  <Stat label="样本外区间" value={backtest.oos?.rows ?? backtest.split?.oos?.rows ?? '—'} sub={`${backtest.oos?.start ?? backtest.split?.oos?.start ?? ''} → ${backtest.oos?.end ?? backtest.split?.oos?.end ?? ''}`} />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead className="border-b border-line text-[10px] uppercase text-muted"><tr><th className="px-3 py-2">周期阶段</th><th className="px-3 py-2 text-right">7D 平均</th><th className="px-3 py-2 text-right">30D 平均</th><th className="px-3 py-2 text-right">胜率</th><th className="px-3 py-2 text-right">样本</th></tr></thead>
                    <tbody>
                      {Object.entries(backtest.by_stage ?? {}).map(([stage, hs]) => {
                        const m = (hs['30d'] ?? {}) as Record<string, number>
                        return <tr key={stage} className="border-b border-line/50"><td className="px-3 py-2 font-mono text-slate-200">{stage}</td><td className="px-3 py-2 text-right font-mono">{fmtNum(((hs['7d'] as Record<string, number>)?.mean_return_pct ?? 0))}%</td><td className={`px-3 py-2 text-right font-mono ${deltaTone(m.mean_return_pct ?? 0)}`}>{fmtNum(m.mean_return_pct)}%</td><td className="px-3 py-2 text-right font-mono">{fmtNum(m.win_rate_pct, 1)}%</td><td className="px-3 py-2 text-right font-mono text-muted">{m.count ?? 0}</td></tr>
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] leading-relaxed text-muted">
                  <StatePill status={status?.quality?.model_status ?? backtest.status} />
                  <span>{backtest.disclaimer}</span>
                </div>
              </div>
            ) : <div className="p-8 text-center font-mono text-muted">BACKTEST DATA INSUFFICIENT — 历史样本不足，不宣称预测准确率</div>}
          </Card>
        </>
      )}
    </div>
  )
}

function SnapshotPanel({ date }: { date: string }) {
  const { data, error, loading } = useData(() => api.snapshot('daily', date), [date])
  if (loading) return <div className="font-mono text-[10px] text-muted">检查快照文件…</div>
  if (error || !data) return (
    <div className="rounded border border-line bg-base/30 p-3 text-[10px] leading-relaxed text-muted">
      该日期无独立日线快照文件。历史读数已保存在 <span className="font-mono">history.json</span> 合并视图与
      <span className="font-mono"> history_segments/{date.slice(0, 4)}.json</span> 年度分片中，二者均为当时已发布值，不是事后重算。
    </div>
  )
  return (
    <div className="rounded border border-up/30 bg-up/5 p-3 text-[10px] leading-relaxed text-slate-300">
      ✓ 存在当日正式日线快照 <span className="font-mono">{date}.json</span> · FWI {fmtNum(data.fwi.value)} ·
      阶段 {data.fwi.stage.cn} · 公式 {data.formula_version ?? 'FWI-1.0.0'} · 快照时间 {data.generated_at}
    </div>
  )
}
