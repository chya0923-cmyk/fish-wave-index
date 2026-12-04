import { useState } from 'react'
import {
  useAttribution, useMirror, useHeatmap, useReport, useBacktest, useHistory, useLatest,
} from '../hooks/useData'
import { Card, CardHeader, Stat, StatePill } from '../components/Card'
import PageHeader from '../components/PageHeader'
import FactorPanel from '../components/FactorPanel'
import WaterfallChart from '../charts/WaterfallChart'
import FwiChart from '../charts/FwiChart'
import { stageColor } from '../components/Gauge'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { PerfStats } from '../types'

const TABS = [
  { k: 'factors' as const, cn: '因子结构' },
  { k: 'attribution' as const, cn: '变化归因' },
  { k: 'mirror' as const, cn: '周期镜像' },
  { k: 'heatmap' as const, cn: '温度地图' },
  { k: 'report' as const, cn: '每日报告' },
  { k: 'backtest' as const, cn: '回测验证' },
]
type TabKey = typeof TABS[number]['k']

const RANGES = [{ label: '90D', n: 90 }, { label: '180D', n: 180 }, { label: '1Y', n: 365 }, { label: 'ALL', n: 'all' as const }]

function CopyBtn({ text, label = '复制全文' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text; document.body.appendChild(ta); ta.select()
      document.execCommand('copy'); document.body.removeChild(ta)
    }
    setDone(true); setTimeout(() => setDone(false), 1800)
  }
  return (
    <button onClick={copy} className={`rounded-full border px-3 py-1 text-[10.5px] transition-colors ${
      done ? 'border-up/50 text-up' : 'border-line/70 text-muted hover:border-up/40 hover:text-up'}`}>
      {done ? '已复制' : label}
    </button>
  )
}

export default function Cycle() {
  const [tab, setTab] = useState<TabKey>('factors')
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="周期分析" en="CYCLE LAB" sub="FWI 历史走势、变化归因与周期状态研究" />

      <CycleOverview />

      <div className="relative">
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {TABS.map((t) => (
            <button key={t.k} onClick={() => setTab(t.k)} aria-pressed={tab === t.k}
              className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] transition-colors ${
                tab === t.k ? 'border-up/40 bg-up/10 font-medium text-up' : 'border-line/70 bg-panel/50 text-muted hover:text-slate-200'
              }`}>
              {t.cn}
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-base to-transparent sm:hidden" />
      </div>

      {tab === 'factors' && <FactorsTab />}
      {tab === 'attribution' && <AttributionPanel />}
      {tab === 'mirror' && <MirrorPanel />}
      {tab === 'heatmap' && <HeatmapPanel />}
      {tab === 'report' && <ReportPanel />}
      {tab === 'backtest' && <BacktestPanel />}
    </div>
  )
}

/* ---------------- Overview ---------------- */
function CycleOverview() {
  const { data: latest } = useLatest()
  const { data: history } = useHistory()
  const [range, setRange] = useState<number | 'all'>(180)
  const fwi = latest?.fwi

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-[12.5px] font-medium text-slate-100">FWI 历史走势</h2>
          <p className="mt-0.5 text-[10.5px] text-muted">日线读数 · 每个点均为当日已发布的指数值</p>
        </div>
        <div className="flex rounded-full border border-line/70 bg-elev/40 p-0.5">
          {RANGES.map((r) => (
            <button key={r.label} onClick={() => setRange(r.n)} aria-pressed={range === r.n}
              className={`rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors ${
                range === r.n ? 'bg-panel text-slate-100 shadow-sm' : 'text-muted'}`}>{r.label}</button>
          ))}
        </div>
      </div>

      {fwi && (
        <div className="grid grid-cols-2 gap-2.5 px-4 pt-4 sm:grid-cols-4 sm:px-5">
          <div className="rounded-xl border border-line/60 bg-elev/30 px-3 py-2.5">
            <div className="text-[10px] text-dim">当前 FWI</div>
            <div className="num mt-0.5 text-[18px] font-medium" style={{ color: stageColor(fwi.value) }}>{fmtNum(fwi.value, 2)}</div>
          </div>
          <div className="rounded-xl border border-line/60 bg-elev/30 px-3 py-2.5">
            <div className="text-[10px] text-dim">周期阶段</div>
            <div className="mt-0.5 text-[15px] font-medium" style={{ color: stageColor(fwi.value) }}>{fwi.stage.cn}</div>
          </div>
          <div className="rounded-xl border border-line/60 bg-elev/30 px-3 py-2.5">
            <div className="text-[10px] text-dim">28D 方向</div>
            <div className={`num mt-0.5 text-[15px] ${fwi.direction.code === 'UP' ? 'text-up' : fwi.direction.code === 'DOWN' ? 'text-risk' : 'text-slate-200'}`}>
              {fwi.direction.cn}
              {fwi.direction.change_28d !== undefined && <span className="ml-1.5 text-[10px] opacity-70">{fwi.direction.change_28d > 0 ? '+' : ''}{fmtNum(fwi.direction.change_28d, 1)}</span>}
            </div>
          </div>
          <div className="rounded-xl border border-line/60 bg-elev/30 px-3 py-2.5">
            <div className="text-[10px] text-dim">CM / FRI</div>
            <div className="num mt-0.5 text-[15px] text-slate-200">
              {fmtNum(latest?.cm.value, 1)} <span className="text-dim">/</span> {fmtNum(latest?.fri.value, 1)}
            </div>
          </div>
        </div>
      )}

      <div className="px-1.5 pb-2 pt-2 sm:px-2">
        {history && history.rows.length > 0
          ? <FwiChart rows={history.rows} days={range} height={300} />
          : <div className="py-24 text-center text-[12px] text-dim">暂无历史数据</div>}
      </div>
    </Card>
  )
}

function FactorsTab() {
  const { data: latest } = useLatest()
  if (!latest) return <Card className="p-8 text-center text-[12px] text-dim">加载因子数据…</Card>
  return <FactorPanel latest={latest} />
}

/* ---------------- Attribution ---------------- */
function AttributionPanel() {
  const { data, error } = useAttribution()
  const [w, setW] = useState('1d')
  if (error) return <Card className="p-8 text-center text-risk">归因数据加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>
  const win = data.windows[w] ?? data.windows['1d']
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="变化归因" sub={data.method}
          right={<div className="flex rounded-full border border-line/70 bg-elev/40 p-0.5">{Object.keys(data.windows).map((k) => (
            <button key={k} onClick={() => setW(k)} className={`rounded-full px-2.5 py-1 font-mono text-[10px] ${w === k ? 'bg-panel text-slate-100 shadow-sm' : 'text-muted'}`}>{k.toUpperCase()}</button>
          ))}</div>} />
        {win ? (
          <>
            <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4 sm:p-5">
              <Stat label={`起始 ${win.from}`} value={fmtNum(win.fwi_prev)} sub="FWI" />
              <Stat label={`结束 ${win.to}`} value={fmtNum(win.fwi_now)} sub="FWI" />
              <Stat label="实际变化" value={`${win.published_delta > 0 ? '+' : ''}${fmtNum(win.published_delta)}`} tone={win.published_delta > 0 ? 'up' : 'risk'} />
              <Stat label="归因残差" value={fmtNum(win.residual, 3)} sub="仅四舍五入误差" />
            </div>
            <div className="px-2 pb-2"><WaterfallChart window={win} /></div>
          </>
        ) : <div className="p-8 text-center text-[12px] text-dim">数据不足</div>}
      </Card>

      {win && (
        <Card>
          <CardHeader title="逐因子分解" sub="分数效应 = 上期权重 × 分数变化 · 权重效应 = 权重变化 × 本期分数" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[12px]">
              <thead className="border-b border-line/70 text-[10px] uppercase tracking-wider text-dim">
                <tr><th className="px-4 py-2.5">因子</th><th className="px-4 py-2.5 text-right">上期</th><th className="px-4 py-2.5 text-right">本期</th>
                  <th className="px-4 py-2.5 text-right">权重</th><th className="px-4 py-2.5 text-right">分数效应</th><th className="px-4 py-2.5 text-right">权重效应</th><th className="px-4 py-2.5 text-right">合计</th></tr>
              </thead>
              <tbody>
                {win.factors.map((f) => (
                  <tr key={f.key} className="border-b border-line/40">
                    <td className="px-4 py-2.5 text-slate-200">{f.name}</td>
                    <td className="px-4 py-2.5 text-right num text-muted">{fmtNum(f.score_prev)}</td>
                    <td className="px-4 py-2.5 text-right num">{fmtNum(f.score_now)}</td>
                    <td className="px-4 py-2.5 text-right num text-muted">{(f.eff_weight_now * 100).toFixed(1)}%</td>
                    <td className={`px-4 py-2.5 text-right num ${deltaTone(f.score_effect)}`}>{fmtNum(f.score_effect, 3)}</td>
                    <td className={`px-4 py-2.5 text-right num ${deltaTone(f.weight_effect)}`}>{fmtNum(f.weight_effect, 3)}</td>
                    <td className={`px-4 py-2.5 text-right num font-medium ${deltaTone(f.total)}`}>{f.total > 0 ? '+' : ''}{fmtNum(f.total, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line/70 px-4 py-3 text-[10.5px] leading-relaxed text-muted">
            {data.headline.strongest && <div>贡献最大：<span className="text-up">{data.headline.strongest.name} {fmtNum(data.headline.strongest.value, 3)}</span> · 拖累最大：<span className="text-risk">{data.headline.weakest?.name} {fmtNum(data.headline.weakest?.value, 3)}</span></div>}
          </div>
        </Card>
      )}
    </div>
  )
}

/* ---------------- Mirror ---------------- */
function MirrorPanel() {
  const { data, error } = useMirror()
  if (error) return <Card className="p-8 text-center text-risk">镜像数据加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>
  if (data.status !== 'OK') return <Card className="p-8 text-center text-[12px] text-dim">{data.status} — {data.reason ?? '样本不足'}</Card>
  const s = data.summary!
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="周期镜像" sub={data.method} right={<StatePill status="NORMAL" />} />
        <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4 sm:p-5 lg:grid-cols-7">
          <Stat label="当前 FWI" value={fmtNum(data.current_state?.fwi)} sub={data.current_state?.stage ?? ''} />
          <Stat label="CM" value={fmtNum(data.current_state?.cm)} />
          <Stat label="FRI" value={fmtNum(data.current_state?.fri)} tone="risk" />
          <Stat label="候选样本" value={s.candidate_pool} />
          <Stat label="选中样本" value={s.selected_matches} />
          <Stat label="平均 30D" value={`${fmtNum(s.avg_fwd_30d_pct)}%`} tone={(s.avg_fwd_30d_pct ?? 0) > 0 ? 'up' : 'risk'} />
          <Stat label="平均 90D" value={`${fmtNum(s.avg_fwd_90d_pct)}%`} sub={`上涨占比 ${fmtNum(s.positive_30d_ratio_pct, 1)}%`} tone={(s.avg_fwd_90d_pct ?? 0) > 0 ? 'up' : 'risk'} />
        </div>
      </Card>
      <Card>
        <CardHeader title="历史相似状态" sub={`按相似度排序 · 样本 ${s.selected_matches} · 收益为之后真实结果`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead className="border-b border-line/70 text-[10px] uppercase tracking-wider text-dim">
              <tr><th className="px-4 py-2.5">日期</th><th className="px-4 py-2.5 text-right">相似度</th><th className="px-4 py-2.5 text-right">维度</th>
                <th className="px-4 py-2.5 text-right">FWI</th><th className="px-4 py-2.5 text-right">CM</th><th className="px-4 py-2.5 text-right">FRI</th>
                <th className="px-4 py-2.5 text-right">BTC</th><th className="px-4 py-2.5 text-right">+30D</th><th className="px-4 py-2.5 text-right">+90D</th><th className="px-4 py-2.5 text-right">90D 回撤</th></tr>
            </thead>
            <tbody>
              {data.matches.map((m) => (
                <tr key={m.date} className="border-b border-line/40">
                  <td className="px-4 py-2.5 num text-slate-200">{m.date}<div className="text-[9.5px] text-dim">{m.stage}</div></td>
                  <td className="px-4 py-2.5 text-right num text-up">{fmtNum(m.similarity, 1)}%</td>
                  <td className="px-4 py-2.5 text-right num text-dim">{m.dimensions}/9</td>
                  <td className="px-4 py-2.5 text-right num">{fmtNum(m.fwi)}</td>
                  <td className="px-4 py-2.5 text-right num text-muted">{fmtNum(m.cm)}</td>
                  <td className="px-4 py-2.5 text-right num text-muted">{fmtNum(m.fri)}</td>
                  <td className="px-4 py-2.5 text-right num">{fmtMoney(m.btc_price)}</td>
                  <td className={`px-4 py-2.5 text-right num ${deltaTone(m.fwd_30d_pct ?? 0)}`}>{m.fwd_30d_pct === null ? '—' : `${m.fwd_30d_pct > 0 ? '+' : ''}${fmtNum(m.fwd_30d_pct)}%`}</td>
                  <td className={`px-4 py-2.5 text-right num ${deltaTone(m.fwd_90d_pct ?? 0)}`}>{m.fwd_90d_pct === null ? '—' : `${m.fwd_90d_pct > 0 ? '+' : ''}${fmtNum(m.fwd_90d_pct)}%`}</td>
                  <td className="px-4 py-2.5 text-right num text-risk">{fmtNum(m.max_drawdown_90d_pct)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line/70 px-4 py-3 text-[10px] leading-relaxed text-muted">
          平均随后 90 日最大回撤 {fmtNum(s.avg_max_drawdown_90d_pct)}% · 历史相似性不构成未来预测。
        </div>
      </Card>
    </div>
  )
}

/* ---------------- Heatmap ---------------- */
function HeatmapPanel() {
  const { data, error } = useHeatmap()
  if (error) return <Card className="p-8 text-center text-risk">温度地图加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>
  const s = data.summary
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="温度地图" sub={data.method} />
        <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4 sm:p-5 lg:grid-cols-7">
          <Stat label="资产数" value={s.asset_count} sub={`${s.with_reading} 个有读数`} />
          <Stat label="平均温度" value={fmtNum(s.avg_temperature, 1)} />
          <Stat label="BTC" value={fmtNum(s.btc_temperature, 1)} />
          <Stat label="ETH" value={fmtNum(s.eth_temperature, 1)} />
          <Stat label="山寨均值" value={fmtNum(s.alt_avg_temperature, 1)} sub={`BTC−山寨 ${fmtNum(s.btc_minus_alt, 1)}`} />
          <Stat label="EMA50 上方" value={`${fmtNum(s.above_ema50_pct, 0)}%`} />
          <Stat label="SMA200 上方" value={`${fmtNum(s.above_sma200_pct, 0)}%`} />
        </div>
        <div className="border-t border-line/70 px-4 py-3 text-[11.5px] text-slate-300">{s.regime_hint}</div>
      </Card>
      <Card>
        <CardHeader title="资产温度" sub="按五段周期温度映射 · 数据不足明确标记" />
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 sm:p-5 lg:grid-cols-5">
          {data.assets.map((a) => {
            const c = a.temperature === null ? 'rgb(var(--c-line))' : stageColor(a.temperature)
            return (
              <div key={a.symbol} className="rounded-xl border border-line/60 bg-elev/20 p-3">
                <div className="flex items-baseline justify-between">
                  <span className="num text-[13px] font-medium text-slate-100">{a.symbol}</span>
                  <span className="num text-[17px]" style={{ color: c }}>{a.temperature === null ? '—' : fmtNum(a.temperature, 0)}</span>
                </div>
                <div className="mt-0.5 truncate text-[9.5px] text-dim">{a.name ?? ''} · #{a.rank ?? '—'}</div>
                <div className="mt-2 space-y-0.5 text-[10px]">
                  <div className="flex justify-between"><span className="text-dim">现价</span><span className="num">{fmtMoney(a.price)}</span></div>
                  <div className="flex justify-between"><span className="text-dim">7D</span><span className={`num ${deltaTone(a.change_7d_pct ?? 0)}`}>{fmtNum(a.change_7d_pct, 1)}%</span></div>
                  <div className="flex justify-between"><span className="text-dim">EMA50</span><span className="num text-muted">{a.dist_ema50_pct === null ? '—' : `${fmtNum(a.dist_ema50_pct, 1)}%`}</span></div>
                  <div className="flex justify-between"><span className="text-dim">SMA200</span><span className="num text-muted">{a.dist_sma200_pct === null ? '—' : `${fmtNum(a.dist_sma200_pct, 1)}%`}</span></div>
                </div>
                <div className={`mt-2 text-[9px] ${a.status === 'OK' ? 'text-up/80' : a.status === 'PARTIAL' ? 'text-amber/80' : 'text-risk/80'}`}>
                  {a.status === 'OK' ? '完整' : a.status === 'PARTIAL' ? '数据不足' : '无数据'} · {a.history_bars} bars
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

/* ---------------- Daily report ---------------- */
function ReportPanel() {
  const { data, error } = useReport()
  if (error) return <Card className="p-8 text-center text-risk">报告加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="每日市场报告" sub={`${data.date} · ${data.generated_from}`} right={<CopyBtn text={data.full_report} />} />
        <pre className="overflow-x-auto whitespace-pre-wrap p-4 font-sans text-[12px] leading-relaxed text-slate-300 sm:p-5">{data.full_report}</pre>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader title="社群短版" sub="适合直接复制发布" right={<CopyBtn text={data.short_report} label="复制" />} />
          <pre className="whitespace-pre-wrap p-4 font-sans text-[12px] leading-relaxed text-slate-300">{data.short_report}</pre>
        </Card>
        <Card className="p-4">
          <div className="text-[10px] uppercase tracking-[0.14em] text-dim">数据口径</div>
          <div className="mt-2 space-y-1 text-[10.5px] leading-relaxed text-muted">
            <div>· 全部数字来自计算引擎，不由 AI 编造行情。</div>
            <div>· 缺失数据一律显示「—」，不填充、不推测。</div>
            <div>· 最强/最弱因子按归因贡献排序。</div>
            <div>· 模型 {data.model_version} · 公式 {data.formula_version}</div>
          </div>
        </Card>
      </div>
    </div>
  )
}

/* ---------------- Backtest ---------------- */
function pct(v: number | null | undefined) { return v === null || v === undefined ? '—' : `${fmtNum(v, 2)}%` }
function PerfCell({ s }: { s?: PerfStats }) {
  if (!s || !s.count) return <span className="text-dim">样本不足</span>
  return <span>{pct(s.mean_return_pct)} <span className="text-dim">/ 胜率 {fmtNum(s.win_rate_pct, 0)}% / n={s.count}</span></span>
}

function BacktestPanel() {
  const { data, error } = useBacktest()
  if (error) return <Card className="p-8 text-center text-risk">回测数据加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>
  const buckets = data.by_fwi_bucket ?? {}
  const friBuckets = data.by_fri_bucket ?? {}
  const wf = data.walk_forward?.folds ?? []
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="分区间回测" sub={`样本 ${data.sample_size} 个交易日 · 未来 7 / 30 / 90 日真实收益`} />
        <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4 sm:p-5">
          <Stat label="样本外区间" value={data.oos?.rows ?? '—'} sub={`${data.oos?.start ?? ''} → ${data.oos?.end ?? ''}`} />
          <Stat label="OOS FWI 策略 30D" value={pct(data.oos?.fwi_strategy_30d?.mean_return_pct)} sub="分阶段仓位" tone="up" />
          <Stat label="OOS BTC 持有 30D" value={pct(data.oos?.btc_buy_hold_30d?.mean_return_pct)} sub="基准" />
          <Stat label="近似独立 30D 样本" value={data.sample_overlap?.approx_independent_30d_samples ?? '—'} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="按 FWI 周期阶段" sub="均值 / 胜率 / 样本数" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[12px]">
              <thead className="border-b border-line/70 text-[10px] uppercase text-dim"><tr><th className="px-3 py-2.5">区间</th><th className="px-3 py-2.5 text-right">7D</th><th className="px-3 py-2.5 text-right">30D</th><th className="px-3 py-2.5 text-right">90D</th></tr></thead>
              <tbody>{Object.entries(buckets).map(([k, hs]) => (
                <tr key={k} className="border-b border-line/40"><td className="px-3 py-2.5 text-slate-200">{k}</td>
                  {['7d', '30d', '90d'].map((h) => <td key={h} className="px-3 py-2.5 text-right num"><PerfCell s={hs[h]} /></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="按 FRI 风险区间" sub="高风险区间不代表必然下跌" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-[12px]">
              <thead className="border-b border-line/70 text-[10px] uppercase text-dim"><tr><th className="px-3 py-2.5">区间</th><th className="px-3 py-2.5 text-right">7D</th><th className="px-3 py-2.5 text-right">30D</th><th className="px-3 py-2.5 text-right">90D</th></tr></thead>
              <tbody>{Object.entries(friBuckets).map(([k, hs]) => (
                <tr key={k} className="border-b border-line/40"><td className="px-3 py-2.5 text-slate-200">{k}</td>
                  {['7d', '30d', '90d'].map((h) => <td key={h} className="px-3 py-2.5 text-right num"><PerfCell s={hs[h]} /></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Walk-forward 前向检验" sub={data.walk_forward?.method ?? '按时间顺序逐段样本外检验'} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead className="border-b border-line/70 text-[10px] uppercase text-dim"><tr><th className="px-3 py-2.5">折</th><th className="px-3 py-2.5">训练区间</th><th className="px-3 py-2.5">测试区间</th><th className="px-3 py-2.5 text-right">FWI 策略 30D</th><th className="px-3 py-2.5 text-right">BTC 持有 30D</th></tr></thead>
            <tbody>{wf.map((f) => (
              <tr key={f.fold} className="border-b border-line/40">
                <td className="px-3 py-2.5 num text-up">#{f.fold}</td>
                <td className="px-3 py-2.5 num text-[10px] text-muted">{f.train}</td>
                <td className="px-3 py-2.5 num text-[10px] text-muted">{f.test}</td>
                <td className="px-3 py-2.5 text-right num"><PerfCell s={f.fwi_strategy_30d} /></td>
                <td className="px-3 py-2.5 text-right num"><PerfCell s={f.btc_buy_hold_30d} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <div className="text-[10px] uppercase tracking-[0.14em] text-dim">局限性</div>
        <div className="mt-2 grid grid-cols-1 gap-2 text-[10.5px] leading-relaxed text-muted sm:grid-cols-2">
          <div className="text-amber/85">{data.disclaimer}</div>
          <div>{(data.limitations ?? []).map((l, i) => <div key={i}>· {l}</div>)}</div>
        </div>
      </Card>
    </div>
  )
}
