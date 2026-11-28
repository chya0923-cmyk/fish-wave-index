import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  useLatest, useHistory, useHistoryWeekly, useHistoryMonthly, useEvents,
} from '../hooks/useData'
import { Card, CardHeader, Stat, StatePill, Bar, KV, Sparkline } from '../components/Card'
import LivePriceCard from '../components/LivePriceCard'
import { useLivePrice } from '../hooks/useLivePrice'
import Gauge, { stageColor } from '../components/Gauge'
import FwiChart from '../charts/FwiChart'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { FactorKey, HistoryRow, MarketEvent } from '../types'

const RANGES = [
  { label: '30D', n: 30 }, { label: '90D', n: 90 }, { label: '180D', n: 180 },
  { label: '1Y', n: 365 }, { label: 'ALL', n: 'all' as const },
]
const FACTOR_ORDER: FactorKey[] = ['trend', 'breadth', 'spot_flow', 'leverage', 'valuation']
const TIMEFRAMES = [{ k: 'D' as const, label: '日线 D' }, { k: 'W' as const, label: '周线 W' }, { k: 'M' as const, label: '月线 M' }]

export default function Dashboard() {
  const { data: latest, error } = useLatest()
  const { data: history } = useHistory()
  const { data: weekly } = useHistoryWeekly()
  const { data: monthly } = useHistoryMonthly()
  const { data: events } = useEvents()
  const livePrices = useLivePrice(5000, true)
  const [range, setRange] = useState<number | 'all'>(90)
  const [tf, setTf] = useState<'D' | 'W' | 'M'>('D')
  const [showEvents, setShowEvents] = useState(true)
  const [activeEvent, setActiveEvent] = useState<MarketEvent | null>(null)
  const [activeFactor, setActiveFactor] = useState<FactorKey | null>(null)

  const chartRows: HistoryRow[] = useMemo(() => {
    if (tf === 'D') return history?.rows ?? []
    const agg = tf === 'W' ? weekly : monthly
    return (agg?.rows ?? []).map((r) => ({
      date: r.period, timestamp: r.end, fwi: r.fwi_avg ?? r.fwi_close,
      cm: r.cm_avg, fri: r.fri_avg, stage: r.stage ?? '',
      btc_price: r.btc_close, ...r.factors,
    }))
  }, [tf, history, weekly, monthly])

  if (error) return <div className="rounded border border-risk/40 bg-risk/5 p-6 text-risk">数据加载失败：{error}<div className="mt-2 text-muted">请确认 GitHub Actions 已运行并生成 public/data/*.json。</div></div>
  if (!latest) return <div className="py-20 text-center font-mono text-muted">LOADING DATA...</div>

  const { fwi, cm, fri } = latest
  const st = latest.status
  const insufficient = fwi.value === null
  const agg = tf === 'W' ? weekly?.rows?.[weekly.rows.length - 1] : tf === 'M' ? monthly?.rows?.[monthly.rows.length - 1] : null
  const eventList = events?.events ?? []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-wide text-slate-100">鱼波周期指数 <span className="font-mono text-sm text-muted">/ CYCLE DASHBOARD</span></h1>
          <p className="mt-1 text-xs text-muted">
            最新数据 {new Date(latest.as_of).toLocaleString('zh-CN', { hour12: false })} · 平台 {latest.model_version} · 公式 {latest.formula_version}（未变）
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-0.5 rounded border border-line p-0.5">
            {TIMEFRAMES.map((t) => (
              <button key={t.k} onClick={() => setTf(t.k)}
                className={`rounded px-2.5 py-1 font-mono text-[10px] ${tf === t.k ? 'bg-up/15 text-up' : 'text-muted hover:text-slate-200'}`}>{t.label}</button>
            ))}
          </div>
          <StatePill status={st.model_status} />
        </div>
      </div>

      {/* Primary gauge */}
      <Card className="p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted">FWI · 鱼波周期温度</span>
              <span className="font-mono text-[10px] text-muted">0 — 100</span>
            </div>
            <Gauge value={fwi.value} stageCn={fwi.stage.cn} />
            <div className="mt-3 text-center text-[11px] text-muted">
              {fwi.warning} 阶段依据分数与动能方向共同判断，不构成价格预测。
            </div>
          </div>
          <div className="flex flex-col justify-center gap-1 rounded border border-line bg-base/30 p-4">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted">READOUT / 实时读数</div>
            <KV k="24H 变化" v={fwi.change_24h === null ? '—' : `${fwi.change_24h > 0 ? '+' : ''}${fwi.change_24h}`} tone={deltaTone(fwi.change_24h ?? 0)} />
            <KV k="7D 变化" v={fwi.change_7d === null ? '—' : `${fwi.change_7d > 0 ? '+' : ''}${fwi.change_7d}`} tone={deltaTone(fwi.change_7d ?? 0)} />
            <KV k="周期方向" v={`${fwi.direction.cn}${fwi.direction.change_28d !== undefined ? ` (${fwi.direction.change_28d > 0 ? '+' : ''}${fwi.direction.change_28d}/28D)` : ''}`} tone={fwi.direction.code === 'UP' ? 'text-up' : fwi.direction.code === 'DOWN' ? 'text-risk' : undefined} />
            <KV k="数据完整度" v={`${(st.data_coverage.ratio * 100).toFixed(0)}% · ${st.data_coverage.level}`} />
            <KV k="有效因子" v={`${fwi.valid_factors.length} / 5`} />
            <KV k="最新更新时间" v={new Date(latest.as_of).toLocaleString('zh-CN', { hour12: false })} />
            <div className="my-2 border-t border-line" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">MODEL STATUS</span><StatePill status={st.model_status} />
            </div>
            <div className="mt-1 text-[10px] leading-relaxed text-muted">{st.model_status_reason}</div>
            {agg && (
              <div className="mt-3 rounded border border-line bg-panel/60 p-2 text-[10px] text-muted">
                <span className="font-mono text-slate-300">{tf === 'W' ? '本周正式周线' : '本月正式月线'}</span> {agg.period} · {agg.start} → {agg.end}（{agg.bars} 根日线聚合）<br />
                FWI 均值 {fmtNum(agg.fwi_avg)} · 首 {fmtNum(agg.fwi_open)} / 末 {fmtNum(agg.fwi_close)} · CM {fmtNum(agg.cm_avg)} · FRI {fmtNum(agg.fri_avg)}
                <div className="mt-1 opacity-70">周线/月线由已发布日线读数聚合，非独立重算。</div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Three core indices */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CoreCard label="FWI · 周期温度" value={fwi.value} suffix="/100" status={fwi.status}
          desc="市场当前所处的周期位置" color="#16A085"
          spark={(history?.rows ?? []).slice(-90).map((r) => r.fwi)} />
        <CoreCard label="CM · 周期动能" value={cm.value} signed status={cm.status}
          desc="周期正在改善还是恶化（-100…+100）" color="#4A90D9"
          spark={(history?.rows ?? []).slice(-90).map((r) => r.cm)} signedSpark />
        <CoreCard label="FRI · 风险指数" value={fri.value} suffix="/100" status={fri.status}
          desc="杠杆拥挤 · 波动 · 回撤 · 流动性" color="#E05A5A"
          spark={(history?.rows ?? []).slice(-90).map((r) => r.fri)} />
      </div>

      {/* Five factors */}
      <Card>
        <CardHeader title="五大因子 / FACTOR STRUCTURE" sub="分数由 Python 引擎计算 · 点击卡片查看子指标与数据来源 · 贡献 = 有效权重 × 分数"
          right={<Link to="/cycle" className="font-mono text-[10px] text-up hover:underline">查看变化归因 →</Link>} />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {FACTOR_ORDER.map((key) => {
            const f = latest.factors[key]
            if (!f) return null
            const active = activeFactor === key
            return (
              <button key={key} onClick={() => setActiveFactor(active ? null : key)}
                className={`rounded border p-4 text-left transition-colors ${active ? 'border-up/60 bg-up/5' : 'border-line bg-base/40 hover:border-slate-500/50'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-200">{f.name}</span>
                  <span className={`font-mono text-[9px] ${f.score === null ? 'text-risk' : 'text-muted'}`}>{f.status === 'OK' ? 'OK' : 'N/A'}</span>
                </div>
                <div className="mt-3 font-mono text-3xl font-semibold" style={{ color: stageColor(f.score) }}>{f.score ?? '—'}</div>
                <div className="mt-2"><Bar value={f.score} color={stageColor(f.score)} /></div>
                <div className="mt-3 space-y-1 text-[10px] text-muted">
                  <div className="flex justify-between"><span>权重</span><span className="font-mono">{(f.weight * 100).toFixed(0)}%</span></div>
                  <div className="flex justify-between"><span>7D 变化</span><span className={`font-mono ${deltaTone(f.change_7d ?? 0)}`}>{f.change_7d === null ? '—' : `${f.change_7d > 0 ? '+' : ''}${f.change_7d}`}</span></div>
                  <div className="flex justify-between"><span>对 FWI 贡献</span><span className="font-mono text-up">{f.contribution === null ? '—' : fmtNum(f.contribution, 2)}</span></div>
                  <div className="flex justify-between"><span>覆盖率</span><span className="font-mono">{f.coverage === null ? '—' : `${(f.coverage * 100).toFixed(0)}%`}</span></div>
                </div>
                <div className="mt-3 border-t border-line pt-2 font-mono text-[9px] text-muted">{f.sources.join(' · ')}</div>
                {Object.keys(f.proxy_notes).length > 0 && <div className="mt-1 text-[9px] text-amber-500/80">含代理指标</div>}
              </button>
            )
          })}
        </div>
        {activeFactor && latest.factors[activeFactor] && (
          <div className="border-t border-line p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-200">{latest.factors[activeFactor].name} · 子指标明细</span>
              <span className="text-[10px] text-muted">原始值 / 标准化分数 / 权重</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(latest.factors[activeFactor].sub_indicators).map(([code, s]) => (
                <div key={code} className="rounded border border-line bg-base/30 px-3 py-2 text-xs">
                  <div className="flex justify-between"><span className="font-mono text-up">{code}</span><span className="font-mono text-muted">w={s.weight.toFixed(2)}</span></div>
                  <div className="mt-1 font-mono text-lg text-slate-100">{s.score_latest === null ? '—' : fmtNum(s.score_latest)}</div>
                  <div className="text-[9px] text-muted">raw {s.raw_latest === null ? '—' : fmtNum(s.raw_latest, 4)}</div>
                </div>
              ))}
            </div>
            {Object.keys(latest.factors[activeFactor].proxy_notes).length > 0 && (
              <div className="mt-3 space-y-1 text-[10px] text-amber-400/80">
                {Object.entries(latest.factors[activeFactor].proxy_notes).map(([k, v]) => <div key={k}>· {k}：{v}</div>)}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Market overview */}
      <Card>
        <CardHeader title="市场概况 / MARKET OVERVIEW"
          sub={livePrices.live
            ? `${livePrices.mode === 'ws' ? 'WebSocket 逐笔实时推送' : '实时轮询'} · 来源 ${livePrices.BTC?.source ?? '免费公开接口'} · 其余为日线快照`
            : '实时源暂不可用，显示日线快照 · 其余数值来自免费公开接口'}
          right={livePrices.lastUpdate
            ? <span className="font-mono text-[10px] text-up">● LIVE {livePrices.mode === 'ws' ? 'STREAM' : ''} {new Date(livePrices.lastUpdate).toLocaleTimeString('zh-CN', { hour12: false })}</span>
            : undefined} />
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
          <LivePriceCard symbol="BTC" live={livePrices.BTC}
            fallback={{ price: latest.market.btc.price ?? null, change24h: latest.market.btc.change_24h_pct ?? null, source: latest.market.btc.source ?? null }} />
          <LivePriceCard symbol="ETH" live={livePrices.ETH}
            fallback={{ price: latest.market.eth.price ?? null, change24h: latest.market.eth.change_24h_pct ?? null, source: latest.market.eth.source ?? null }} />
          <Stat label="全市场总市值" value={fmtMoney(latest.market.global.market_cap_usd)} sub="CoinPaprika" />
          <Stat label="24H 成交量" value={fmtMoney(latest.market.global.volume_24h_usd)} sub="CoinPaprika" />
          <Stat label="BTC 市占率" value={fmtNum(latest.market.global.btc_dominance, 2)} sub="%" />
          <Stat label="总市值 24H" value={`${fmtNum(latest.market.global.market_cap_change_24h, 2)}%`} sub="CoinPaprika" />
        </div>
      </Card>

      {/* Cycle history + events */}
      <Card>
        <CardHeader title="周期历史走势 / CYCLE HISTORY"
          sub={`${tf === 'D' ? '日线' : tf === 'W' ? '周线聚合' : '月线聚合'} · ${chartRows.length} 个数据点${insufficient ? ' · 数据不足，不生成指数读数' : ''}`}
          right={<div className="flex flex-wrap items-center gap-1">
            <button onClick={() => setShowEvents((s) => !s)}
              className={`rounded border px-2 py-1 font-mono text-[10px] ${showEvents ? 'border-amber-500/50 bg-amber-500/10 text-amber-400' : 'border-line text-muted'}`}>事件</button>
            {RANGES.map((r) => (
              <button key={r.label} onClick={() => setRange(r.n)}
                className={`rounded border px-2 py-1 font-mono text-[10px] ${range === r.n ? 'border-up/50 bg-up/10 text-up' : 'border-line text-muted hover:text-slate-200'}`}>{r.label}</button>
            ))}
          </div>} />
        <div className="p-2">
          {chartRows.length > 0
            ? <FwiChart rows={chartRows} days={range} events={tf === 'D' ? eventList : []} showEvents={showEvents && tf === 'D'} />
            : <div className="py-24 text-center font-mono text-muted">NO HISTORY DATA</div>}
        </div>
        {showEvents && tf === 'D' && eventList.length > 0 && (
          <div className="border-t border-line px-4 py-3">
            <div className="mb-2 font-mono text-[10px] text-muted">历史事件标记 · 点击查看详情（灰色为指数覆盖起点之前，仅作市场背景）</div>
            <div className="flex flex-wrap gap-1.5">
              {eventList.map((e) => (
                <button key={e.date} onClick={() => setActiveEvent(activeEvent?.date === e.date ? null : e)}
                  className={`rounded border px-2 py-1 text-[10px] ${activeEvent?.date === e.date ? 'border-up/60 bg-up/10 text-up' : e.in_index_history ? 'border-line text-slate-300 hover:border-slate-500' : 'border-line/60 text-muted/60'}`}>
                  <span className="font-mono">{e.date}</span> {e.title}
                </button>
              ))}
            </div>
            {activeEvent && <EventDetail ev={activeEvent} onClose={() => setActiveEvent(null)} />}
          </div>
        )}
      </Card>

      {/* Data quality strip */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <QualityCell label="MODEL STATUS" value={st.model_status} desc={st.model_status_reason} />
          <QualityCell label="DATA COVERAGE" value={`${(st.data_coverage.ratio * 100).toFixed(0)}% · ${st.data_coverage.level}`} desc={st.data_coverage.definition} />
          <QualityCell label="HISTORY STATUS" value={st.history_status.status} desc={`${st.history_status.history_days} / ${st.history_status.required_days} 天 · ${st.history_status.note}`} />
        </div>
        <div className="mt-3 border-t border-line pt-3 text-[10px] text-muted">
          质量自检 {st.checks_passed}/{st.checks_total} 通过 · 三态相互独立 · 缺失数据不填零 ·
          {st.errored_sources.length > 0 && <span className="text-amber-400"> 数据源告警：{st.errored_sources.join('、')}</span>}
          {st.errored_sources.length === 0 && <span> 全部数据源正常</span>}
          {' · '}<Link to="/sources" className="text-up hover:underline">查看数据质量详情 →</Link>
        </div>
      </Card>
    </div>
  )
}

function CoreCard({ label, value, suffix, signed, status, desc, color, spark, signedSpark }: {
  label: string; value: number | null; suffix?: string; signed?: boolean; status: string
  desc: string; color: string; spark: (number | null)[]; signedSpark?: boolean
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted">{label}</span>
        <StatePill status={status} />
      </div>
      <div className="mt-3 font-mono text-4xl font-semibold" style={{ color }}>
        {value === null ? '—' : `${value > 0 && signed ? '+' : ''}${fmtNum(value, 2)}`}
        {value !== null && suffix && <span className="ml-1 text-sm text-muted">{suffix}</span>}
      </div>
      <div className="mt-1 text-[10px] text-muted">{desc}</div>
      <div className="mt-3 h-9"><Sparkline values={spark} color={color} signed={signedSpark} /></div>
      <div className="mt-1 text-right font-mono text-[9px] text-muted">近 90 个数据点</div>
    </Card>
  )
}

function QualityCell({ label, value, desc }: { label: string; value: string; desc: string }) {
  return <div className="rounded border border-line bg-base/30 p-3">
    <div className="font-mono text-[9px] uppercase tracking-widest text-muted">{label}</div>
    <div className="mt-1 font-mono text-sm text-slate-100">{value}</div>
    <div className="mt-1 text-[10px] leading-relaxed text-muted">{desc}</div>
  </div>
}

function EventDetail({ ev, onClose }: { ev: MarketEvent; onClose: () => void }) {
  return (
    <div className="mt-3 rounded border border-line bg-base/40 p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="font-mono text-amber-400">{ev.date}</span> <span className="ml-2 font-semibold text-slate-100">{ev.title}</span>
          <span className="ml-2 rounded border border-line px-1.5 py-0.5 font-mono text-[9px] text-muted">{ev.category}</span>
        </div>
        <button onClick={onClose} className="font-mono text-[10px] text-muted hover:text-slate-200">✕ 关闭</button>
      </div>
      <p className="mt-2 leading-relaxed text-muted">{ev.description}</p>
      <p className="mt-1 text-[10px] text-muted/80">来源核实：{ev.source}</p>
      {ev.in_index_history ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="当时 FWI" value={fmtNum(ev.fwi)} sub={`${ev.stage ?? ''} · ${ev.nearest_date}`} />
          <Stat label="CM" value={fmtNum(ev.cm)} />
          <Stat label="FRI" value={fmtNum(ev.fri)} tone="risk" />
          <Stat label="BTC 价格" value={fmtMoney(ev.btc_price)} />
          <Stat label="随后 7D" value={ev.fwd_7d_pct === null ? '—' : `${ev.fwd_7d_pct > 0 ? '+' : ''}${fmtNum(ev.fwd_7d_pct)}%`} tone={ev.fwd_7d_pct && ev.fwd_7d_pct > 0 ? 'up' : 'risk'} />
          <Stat label="随后 30D" value={ev.fwd_30d_pct === null ? '—' : `${ev.fwd_30d_pct > 0 ? '+' : ''}${fmtNum(ev.fwd_30d_pct)}%`} tone={ev.fwd_30d_pct && ev.fwd_30d_pct > 0 ? 'up' : 'risk'} />
          <Stat label="随后 90D / 最大回撤" value={ev.fwd_90d_pct === null ? '—' : `${ev.fwd_90d_pct > 0 ? '+' : ''}${fmtNum(ev.fwd_90d_pct)}%`} sub={`MDD ${fmtNum(ev.max_drawdown_90d_pct)}%`} />
        </div>
      ) : (
        <div className="mt-3 rounded border border-line p-3 text-[11px] text-muted">{ev.note}</div>
      )}
      <div className="mt-2 text-[10px] text-muted">{ev.note}</div>
    </div>
  )
}
