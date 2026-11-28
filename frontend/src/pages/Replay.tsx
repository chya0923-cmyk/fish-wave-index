import { useMemo, useState } from 'react'
import { useHistory, useBacktest } from '../hooks/useData'
import { Card, CardHeader, Stat } from '../components/Card'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { HistoryRow } from '../types'

export default function Replay() {
  const { data: history } = useHistory()
  const { data: backtest } = useBacktest()
  const rows = history?.rows ?? []
  const [date, setDate] = useState<string>('')

  const selected = useMemo(() => {
    if (!rows.length) return null
    return date ? rows.find((r) => r.date === date) ?? rows[rows.length - 1] : rows[rows.length - 1]
  }, [date, rows])

  const changes = selected ? {
    fwi: selected.fwi,
    stage: selected.stage,
    factors: (['trend', 'breadth', 'spot_flow', 'leverage', 'valuation'] as const).map((k) => ({ k, v: selected[k] })),
  } : null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">周期回放 <span className="font-mono text-sm text-muted">/ REPLAY</span></h1>
          <p className="mt-1 text-xs text-muted">选择历史日期，查看当日指数与随后 7 / 30 / 90 日实际表现</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-muted">历史日期</label>
          <input type="date" value={selected?.date ?? ''} min={rows[0]?.date} max={rows[rows.length - 1]?.date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded border border-line bg-panel px-3 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-up" />
        </div>
      </div>

      {!selected || !changes ? (
        <div className="rounded border border-line bg-panel p-12 text-center font-mono text-muted">NO HISTORY DATA</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="当日 FWI" value={changes.fwi} sub={changes.stage} />
            <Stat label="当日 CM" value={fmtNum(selected.cm)} sub="周期动能" />
            <Stat label="当日 FRI" value={fmtNum(selected.fri)} sub="风险指数" tone="risk" />
            <Stat label="BTC 价格" value={fmtMoney(selected.btc_price)} sub="当日收盘" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="当日因子读数" sub={`${selected.date} · 仅使用该日期已存在的数据`} />
              <div className="space-y-3 p-4">
                {changes.factors.map((f) => (
                  <div key={f.k} className="flex items-center gap-3">
                    <span className="w-28 font-mono text-[11px] text-muted">{f.k}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-base"><div className="h-full bg-neutral" style={{ width: `${f.v ?? 0}%` }} /></div>
                    <span className="w-12 text-right font-mono text-sm text-slate-200">{f.v ?? '—'}</span>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="随后市场表现" sub="事后结果 out-of-sample outcomes · 非当日可得信息" />
              <div className="grid grid-cols-3 gap-3 p-4">
                {[7, 30, 90].map((d) => {
                  const v = selected[`fwd_${d}d_pct` as keyof HistoryRow] as number | null | undefined
                  return <Stat key={d} label={`未来 ${d} 日`} value={v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`} sub={v === null || v === undefined ? '数据不足' : 'BTC 收益'} tone={v !== null && v !== undefined && v > 0 ? 'up' : v !== null && v !== undefined && v < 0 ? 'risk' : 'neutral'} />
                })}
              </div>
            </Card>
          </div>
        </>
      )}

      <Card>
        <CardHeader title="历史回测概要" sub={backtest?.status ?? '—'} />
        {backtest && backtest.status !== 'DATA INSUFFICIENT' ? (
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="样本量" value={backtest.sample_size} sub="交易日" />
              <Stat label="30D BTC 持有均值" value={`${fmtNum((backtest.horizons?.['30d']?.btc_buy_hold as Record<string, number>)?.mean_return_pct)}%`} sub="基准" />
              <Stat label="30D FWI 策略均值" value={`${fmtNum((backtest.horizons?.['30d']?.fwi_staged_strategy as Record<string, number>)?.mean_return_pct)}%`} sub="分阶段仓位" tone="up" />
              <Stat label="样本外区间" value={backtest.split?.oos?.rows ?? '—'} sub={`${backtest.split?.oos?.start ?? ''} → ${backtest.split?.oos?.end ?? ''}`} />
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
            <div className="text-[10px] leading-relaxed text-muted">{backtest.disclaimer}</div>
          </div>
        ) : <div className="p-8 text-center font-mono text-muted">BACKTEST DATA INSUFFICIENT — 历史样本不足，不宣称预测准确率</div>}
      </Card>
    </div>
  )
}
