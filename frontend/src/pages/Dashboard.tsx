import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useLatest, useHistory, useHistoryWeekly, useHistoryMonthly, useEvents, useAssets,
} from '../hooks/useData'
import LivePriceCard from '../components/LivePriceCard'
import LiveBadge from '../components/LiveBadge'
import { useLivePrice } from '../hooks/useLivePrice'
import Gauge, { stageColor } from '../components/Gauge'
import FwiChart from '../charts/FwiChart'
import { fmtNum, deltaTone } from '../utils/format'
import type { HistoryRow, MarketEvent } from '../types'

const RANGES = [
  { label: '30D', n: 30 }, { label: '90D', n: 90 }, { label: '180D', n: 180 },
  { label: '1Y', n: 365 }, { label: 'ALL', n: 'all' as const },
]
const TIMEFRAMES = [{ k: 'D' as const, label: '日线' }, { k: 'W' as const, label: '周线' }, { k: 'M' as const, label: '月线' }]

function fmtDelta(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return `${v > 0 ? '+' : ''}${fmtNum(v, digits)}`
}

export default function Dashboard() {
  const { data: latest, error } = useLatest()
  const { data: history } = useHistory()
  const { data: weekly } = useHistoryWeekly()
  const { data: monthly } = useHistoryMonthly()
  const { data: events } = useEvents()
  const { data: assets } = useAssets()
  const livePrices = useLivePrice(5000, true)

  const [range, setRange] = useState<number | 'all'>(90)
  const [tf, setTf] = useState<'D' | 'W' | 'M'>('D')
  const [showEvents, setShowEvents] = useState(false)
  const [activeEvent, setActiveEvent] = useState<MarketEvent | null>(null)

  const chartRows: HistoryRow[] = useMemo(() => {
    if (tf === 'D') return history?.rows ?? []
    const agg = tf === 'W' ? weekly : monthly
    return (agg?.rows ?? []).map((r) => ({
      date: r.period, timestamp: r.end, fwi: r.fwi_avg ?? r.fwi_close,
      cm: r.cm_avg, fri: r.fri_avg, stage: r.stage ?? '',
      btc_price: r.btc_close, ...r.factors,
    }))
  }, [tf, history, weekly, monthly])

  if (error) {
    return (
      <div className="surface p-6 text-[13px] text-risk">
        数据加载失败：{error}
        <div className="mt-1 text-muted">请稍后刷新，或确认自动更新任务已生成最新数据。</div>
      </div>
    )
  }

  if (!latest) {
    return (
      <div className="space-y-4 animate-fade">
        <div className="surface h-[420px] animate-pulse" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="surface h-[86px] animate-pulse" />)}
        </div>
      </div>
    )
  }

  const { fwi, cm, fri } = latest
  const color = stageColor(fwi.value)
  const insufficient = fwi.value === null
  const eventList = events?.events ?? []
  const updatedIso = latest.generated_at ?? latest.as_of
  const ageH = (Date.now() - new Date(updatedIso).getTime()) / 36e5
  const delayed = ageH > 3.5
  const asOf = new Date(updatedIso).toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  })
  const dataDate = String(latest.as_of).slice(0, 10)

  const breadth = latest.factors.breadth
  const spotFlow = latest.factors.spot_flow
  const leverage = latest.factors.leverage
  const valuation = latest.factors.valuation
  const list = assets?.assets ?? []
  const above50 = list.length ? Math.round((list.filter((a) => a.above_ema50 === true).length / list.length) * 100) : null

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* ---------------- Hero / FWI ---------------- */}
      <section className="surface relative overflow-hidden animate-rise">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[240px]"
          style={{ background: `radial-gradient(60% 100% at 50% 0%, ${color}1f, transparent 72%)` }}
        />
        <div className="relative px-5 pb-5 pt-4 sm:px-8 sm:pb-7 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="eyebrow">FISH WAVE INDEX</div>
              <h1 className="mt-1.5 text-[14px] font-medium tracking-wide text-slate-300">鱼波周期指数</h1>
            </div>
            <div
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] ${
                delayed ? 'border-amber/30 bg-amber/10 text-amber' : 'border-line/70 bg-elev/40 text-dim'
              }`}
              title={delayed ? '数据可能延迟，下一次自动更新后刷新' : '数据更新时间'}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${delayed ? 'bg-amber' : 'bg-up'}`} />
              更新于 {asOf}
              {delayed && <span className="text-[9px]">· 延迟</span>}
            </div>
          </div>

          {/* headline number */}
          <div className="mt-3 flex flex-col items-center text-center sm:mt-4">
            <div
              className="num font-medium leading-none tracking-[-0.045em]"
              style={{ color, fontSize: 'clamp(62px, 16vw, 100px)' }}
            >
              {insufficient ? '—' : <HeroNumber value={fwi.value as number} />}
            </div>

            <div
              className="mt-3 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5"
              style={{ borderColor: `${color}40`, background: `${color}14` }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
              <span className="text-[13px] font-medium" style={{ color }}>{fwi.stage.cn}</span>
              <span className="font-mono text-[9.5px] tracking-wider text-dim">{fwi.stage.en}</span>
            </div>
          </div>

          {/* cycle arc */}
          <div className="mt-1 sm:mt-2">
            <Gauge value={fwi.value} stageCn={fwi.stage.cn} />
          </div>

          {/* 24h / 7d / 28d readout */}
          <div className="mx-auto mt-3 grid max-w-[640px] grid-cols-3 divide-x divide-line/60 rounded-xl border border-line/60 bg-elev/25 sm:mt-4">
            <ReadoutCell label="24H 变化" value={fmtDelta(fwi.change_24h)} tone={deltaTone(fwi.change_24h ?? 0)} />
            <ReadoutCell label="7D 变化" value={fmtDelta(fwi.change_7d)} tone={deltaTone(fwi.change_7d ?? 0)} />
            <ReadoutCell
              label="28D 方向"
              value={fwi.direction.cn}
              sub={fwi.direction.change_28d !== undefined ? fmtDelta(fwi.direction.change_28d) : undefined}
              tone={fwi.direction.code === 'UP' ? 'text-up' : fwi.direction.code === 'DOWN' ? 'text-risk' : 'text-slate-200'}
            />
          </div>

          {/* secondary indices */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
            <span className="inline-flex items-baseline gap-1.5">
              CM 动能
              <b className={`num text-[12px] ${deltaTone(cm.value ?? 0)}`}>{cm.value === null ? '—' : fmtNum(cm.value, 1)}</b>
            </span>
            <span className="h-3 w-px bg-line/80" />
            <span className="inline-flex items-baseline gap-1.5">
              FRI 风险
              <b className="num text-[12px] text-slate-200">{fri.value === null ? '—' : fmtNum(fri.value, 1)}</b>
            </span>
            <span className="h-3 w-px bg-line/80" />
            <Link to="/cycle" className="text-up/90 transition-colors hover:text-up">因子结构 →</Link>
          </div>
        </div>
      </section>

      {/* ---------------- Market overview ---------------- */}
      <section className="animate-rise" style={{ animationDelay: '60ms' }}>
        <div className="mb-2.5 flex items-baseline justify-between px-1">
          <h2 className="text-[13px] font-medium text-slate-200">市场概览</h2>
          <span className="flex items-center gap-2 text-[10px] text-dim">
            <LiveBadge compact />
            <span>BTC / ETH 逐笔 · 指数 5 分钟重算</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <LivePriceCard symbol="BTC" live={livePrices.BTC}
            fallback={{ price: latest.market.btc.price ?? null, change24h: latest.market.btc.change_24h_pct ?? null, source: latest.market.btc.source ?? null }} />
          <LivePriceCard symbol="ETH" live={livePrices.ETH}
            fallback={{ price: latest.market.eth.price ?? null, change24h: latest.market.eth.change_24h_pct ?? null, source: latest.market.eth.source ?? null }} />
          <MetricCard label="市场广度" value={breadth.score} delta={breadth.change_7d}
            hint={above50 !== null ? `EMA50 上方 ${above50}%` : '日线快照'} deltaLabel="7D" />
          <MetricCard label="资金变化" value={spotFlow.score} delta={spotFlow.change_7d} deltaLabel="7D" hint="现货资金因子" />
          <MetricCard label="杠杆风险" value={leverage.score} delta={leverage.change_7d} deltaLabel="7D" invertDelta
            tone={(leverage.score ?? 0) >= 65 ? 'text-risk' : undefined} hint="杠杆拥挤度" />
          <MetricCard label="市场情绪" value={valuation.score} delta={valuation.change_7d} deltaLabel="7D" hint="情绪估值" />
        </div>
      </section>

      {/* ---------------- History ---------------- */}
      <section className="surface animate-rise" style={{ animationDelay: '110ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-[12.5px] font-medium text-slate-100">周期历史走势</h2>
            <p className="mt-0.5 text-[10.5px] text-muted">
              {chartRows.length} 个数据点 · 截至 {dataDate}{insufficient ? ' · 数据不足' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              <div className="flex rounded-full border border-line/70 bg-elev/40 p-0.5">
                {TIMEFRAMES.map((t) => (
                  <button key={t.k} onClick={() => setTf(t.k)} aria-pressed={tf === t.k}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] transition-colors ${
                      tf === t.k ? 'bg-panel text-slate-100 shadow-sm' : 'text-muted hover:text-slate-200'
                    }`}>{t.label}</button>
                ))}
              </div>
              <button onClick={() => setShowEvents((s) => !s)} aria-pressed={showEvents}
                className={`rounded-full border px-2.5 py-1 text-[10.5px] transition-colors ${
                  showEvents ? 'border-amber/40 bg-amber/10 text-amber' : 'border-line/70 text-muted hover:text-slate-200'
                }`}>事件</button>
            </div>
            <div className="order-last flex w-full rounded-full border border-line/70 bg-elev/40 p-0.5 sm:order-none sm:w-auto">
              {RANGES.map((r) => (
                <button key={r.label} onClick={() => setRange(r.n)} aria-pressed={range === r.n}
                  className={`flex-1 rounded-full px-2 py-1 font-mono text-[10px] transition-colors sm:flex-none ${
                    range === r.n ? 'bg-panel text-slate-100 shadow-sm' : 'text-muted hover:text-slate-200'
                  }`}>{r.label}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-2 pb-1 pt-2 sm:px-3">
          {chartRows.length > 0
            ? <FwiChart rows={chartRows} days={range} events={tf === 'D' ? eventList : []} showEvents={showEvents && tf === 'D'} height={300} />
            : <div className="py-24 text-center text-[12px] text-dim">暂无历史数据</div>}
        </div>

        {showEvents && tf === 'D' && eventList.length > 0 && (
          <div className="border-t border-line/70 px-4 py-3.5 sm:px-5">
            <div className="mb-2 text-[10px] text-dim">历史事件 · 点击查看当时读数与事后表现</div>
            <div className="flex flex-wrap gap-1.5">
              {eventList.map((e) => (
                <button key={e.date} onClick={() => setActiveEvent(activeEvent?.date === e.date ? null : e)}
                  className={`rounded-full border px-2.5 py-1 text-[10.5px] transition-colors ${
                    activeEvent?.date === e.date
                      ? 'border-up/50 bg-up/10 text-up'
                      : e.in_index_history ? 'border-line/70 text-slate-300 hover:border-line' : 'border-line/50 text-dim'
                  }`}>
                  <span className="num opacity-70">{e.date.slice(2)}</span> <span className="ml-0.5">{e.title}</span>
                </button>
              ))}
            </div>
            {activeEvent && <EventDetail ev={activeEvent} onClose={() => setActiveEvent(null)} />}
          </div>
        )}
      </section>

      <div className="px-1 pb-1 text-center text-[10px] leading-relaxed text-dim">
        阶段仅描述市场状态，不构成价格预测。
      </div>
    </div>
  )
}

/* ---------------- small pieces ---------------- */

/** Monospace digits keep the hero steady, but a full-width dot cell reads as a
 *  gap at 100px — pull just the decimal point tight. */
function HeroNumber({ value }: { value: number }) {
  const [int, dec] = fmtNum(value, 2).split('.')
  return (
    <span aria-label={fmtNum(value, 2)}>
      {int}
      <span style={{ margin: '0 -0.07em' }}>.</span>
      {dec}
    </span>
  )
}

function ReadoutCell({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="px-2 py-2.5 text-center sm:py-3">
      <div className="text-[10px] tracking-wide text-dim sm:text-[10.5px]">{label}</div>
      <div className={`num mt-1 text-[15px] font-medium sm:text-[17px] ${tone}`}>{value}</div>
      {sub && <div className={`num text-[9.5px] ${tone} opacity-70`}>{sub}</div>}
    </div>
  )
}

function MetricCard({ label, value, delta, deltaLabel = '7D', hint, tone, invertDelta }: {
  label: string; value: number | null; delta: number | null; deltaLabel?: string; hint?: string; tone?: string; invertDelta?: boolean
}) {
  return (
    <div className="rounded-xl border border-line/60 bg-elev/30 px-3.5 py-3">
      <div className="text-[11px] font-medium tracking-wide text-muted">{label}</div>
      <div className={`num mt-1.5 text-[18px] font-medium sm:text-[19px] ${tone ?? 'text-slate-100'}`}>
        {value === null ? '—' : fmtNum(value, 0)}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1.5 text-[11px]">
        <span className={`num ${deltaTone(invertDelta ? -(delta ?? 0) : (delta ?? 0))}`}>{fmtDelta(delta)}</span>
        <span className="text-[10px] text-dim">{hint ?? deltaLabel}</span>
      </div>
    </div>
  )
}

function EventDetail({ ev, onClose }: { ev: MarketEvent; onClose: () => void }) {
  const Cell = ({ k, v, tone }: { k: string; v: string; tone?: string }) => (
    <div className="rounded-lg border border-line/60 bg-elev/30 px-3 py-2">
      <div className="text-[9.5px] text-dim">{k}</div>
      <div className={`num mt-0.5 text-[13px] ${tone ?? 'text-slate-200'}`}>{v}</div>
    </div>
  )
  return (
    <div className="mt-3 rounded-xl border border-line/60 bg-elev/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="num text-[11px] text-amber">{ev.date}</span>
          <span className="ml-2 text-[13px] font-medium text-slate-100">{ev.title}</span>
          <span className="ml-2 rounded-full border border-line/70 px-2 py-0.5 text-[9.5px] text-dim">{ev.category}</span>
        </div>
        <button onClick={onClose} className="text-[10.5px] text-dim transition-colors hover:text-slate-200">关闭</button>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{ev.description}</p>
      {ev.in_index_history ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <Cell k="当时 FWI" v={fmtNum(ev.fwi)} tone="text-slate-100" />
          <Cell k="CM" v={fmtNum(ev.cm)} />
          <Cell k="FRI" v={fmtNum(ev.fri)} tone="text-risk" />
          <Cell k="BTC" v={ev.btc_price === null ? '—' : `$${ev.btc_price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`} />
          <Cell k="随后 7D" v={ev.fwd_7d_pct === null ? '—' : `${fmtDelta(ev.fwd_7d_pct)}%`} tone={deltaTone(ev.fwd_7d_pct ?? 0)} />
          <Cell k="随后 30D" v={ev.fwd_30d_pct === null ? '—' : `${fmtDelta(ev.fwd_30d_pct)}%`} tone={deltaTone(ev.fwd_30d_pct ?? 0)} />
          <Cell k="随后 90D" v={ev.fwd_90d_pct === null ? '—' : `${fmtDelta(ev.fwd_90d_pct)}%`} tone={deltaTone(ev.fwd_90d_pct ?? 0)} />
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-line/60 p-3 text-[11px] text-muted">{ev.note}</div>
      )}
      <div className="mt-2 text-[10px] text-dim">来源：{ev.source}</div>
    </div>
  )
}
