import { useState } from 'react'
import {
  useAttribution, useMirror, useHeatmap, useReport, useBacktest,
} from '../hooks/useData'
import { Card, CardHeader, Stat, StatePill } from '../components/Card'
import WaterfallChart from '../charts/WaterfallChart'
import { stageColor } from '../components/Gauge'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'
import type { PerfStats } from '../types'

const TABS = [
  { k: 'attribution' as const, cn: '变化归因', en: 'ATTRIBUTION' },
  { k: 'mirror' as const, cn: '周期镜像', en: 'CYCLE MIRROR' },
  { k: 'heatmap' as const, cn: '温度地图', en: 'HEATMAP' },
  { k: 'report' as const, cn: '每日报告', en: 'DAILY REPORT' },
  { k: 'backtest' as const, cn: '回测验证', en: 'BACKTEST' },
]
type TabKey = typeof TABS[number]['k']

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
  return <button onClick={copy} className={`rounded border px-3 py-1.5 font-mono text-[10px] ${done ? 'border-up/60 text-up' : 'border-line text-muted hover:text-slate-200'}`}>{done ? '✓ 已复制' : label}</button>
}

export default function Cycle() {
  const [tab, setTab] = useState<TabKey>('attribution')
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">周期分析 <span className="font-mono text-sm text-muted">/ CYCLE LAB</span></h1>
        <p className="mt-1 text-xs text-muted">鱼波研究工作台 · 所有数值来自 Python 计算引擎，前端不重算指数</p>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-panel p-1">
        {TABS.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)}
            className={`whitespace-nowrap rounded px-3 py-2 text-xs transition-colors ${tab === t.k ? 'bg-up/15 text-up' : 'text-muted hover:text-slate-200'}`}>
            {t.cn} <span className="ml-1 hidden font-mono text-[9px] opacity-60 sm:inline">{t.en}</span>
          </button>
        ))}
      </div>
      {tab === 'attribution' && <AttributionPanel />}
      {tab === 'mirror' && <MirrorPanel />}
      {tab === 'heatmap' && <HeatmapPanel />}
      {tab === 'report' && <ReportPanel />}
      {tab === 'backtest' && <BacktestPanel />}
    </div>
  )
}

/* ---------------- Attribution ---------------- */
function AttributionPanel() {
  const { data, error } = useAttribution()
  const [w, setW] = useState('1d')
  if (error) return <Card className="p-8 text-center text-risk">归因数据加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center font-mono text-muted">LOADING ATTRIBUTION...</Card>
  const win = data.windows[w] ?? data.windows['1d']
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="FISH WAVE ATTRIBUTION · 鱼波变化归因" sub={data.method}
          right={<div className="flex gap-1">{Object.keys(data.windows).map((k) => (
            <button key={k} onClick={() => setW(k)} className={`rounded border px-2 py-1 font-mono text-[10px] ${w === k ? 'border-up/50 bg-up/10 text-up' : 'border-line text-muted'}`}>{k.toUpperCase()}</button>
          ))}</div>} />
        {win ? (
          <>
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              <Stat label={`起始 ${win.from}`} value={fmtNum(win.fwi_prev)} sub="FWI" />
              <Stat label={`结束 ${win.to}`} value={fmtNum(win.fwi_now)} sub="FWI" />
              <Stat label="实际变化" value={`${win.published_delta > 0 ? '+' : ''}${fmtNum(win.published_delta)}`} tone={win.published_delta > 0 ? 'up' : 'risk'} />
              <Stat label="归因残差" value={fmtNum(win.residual, 3)} sub="仅四舍五入误差" />
            </div>
            <div className="px-2 pb-2"><WaterfallChart window={win} /></div>
          </>
        ) : <div className="p-8 text-center font-mono text-muted">DATA INSUFFICIENT</div>}
      </Card>

      {win && (
        <Card>
          <CardHeader title="逐因子分解" sub="分数效应 = 上期有效权重 × 分数变化；权重效应 = 有效权重变化 × 本期分数" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
                <tr><th className="px-4 py-2">因子</th><th className="px-4 py-2 text-right">上期分数</th><th className="px-4 py-2 text-right">本期分数</th>
                  <th className="px-4 py-2 text-right">有效权重</th><th className="px-4 py-2 text-right">分数效应</th><th className="px-4 py-2 text-right">权重效应</th><th className="px-4 py-2 text-right">合计贡献</th></tr>
              </thead>
              <tbody>
                {win.factors.map((f) => (
                  <tr key={f.key} className="border-b border-line/50">
                    <td className="px-4 py-2 text-slate-200">{f.name}<span className="ml-2 font-mono text-[9px] text-muted">{f.key}</span></td>
                    <td className="px-4 py-2 text-right font-mono text-muted">{fmtNum(f.score_prev)}</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtNum(f.score_now)}</td>
                    <td className="px-4 py-2 text-right font-mono text-muted">{(f.eff_weight_now * 100).toFixed(1)}%</td>
                    <td className={`px-4 py-2 text-right font-mono ${deltaTone(f.score_effect)}`}>{fmtNum(f.score_effect, 3)}</td>
                    <td className={`px-4 py-2 text-right font-mono ${deltaTone(f.weight_effect)}`}>{fmtNum(f.weight_effect, 3)}</td>
                    <td className={`px-4 py-2 text-right font-mono font-semibold ${deltaTone(f.total)}`}>{f.total > 0 ? '+' : ''}{fmtNum(f.total, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line p-4 text-[10px] leading-relaxed text-muted">
            {data.headline.strongest && <div className="mb-1">贡献最大：<span className="text-up">{data.headline.strongest.name} {fmtNum(data.headline.strongest.value, 3)}</span> · 拖累最大：<span className="text-risk">{data.headline.weakest?.name} {fmtNum(data.headline.weakest?.value, 3)}</span></div>}
            {data.notes.map((n, i) => <div key={i}>· {n}</div>)}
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
  if (!data) return <Card className="p-8 text-center font-mono text-muted">LOADING MIRROR...</Card>
  if (data.status !== 'OK') return <Card className="p-8 text-center font-mono text-muted">{data.status} — {data.reason ?? '样本不足'}</Card>
  const s = data.summary!
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="FISH WAVE CYCLE MIRROR · 鱼波周期镜像"
          sub={data.method}
          right={<StatePill status="NORMAL" />} />
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="当前 FWI" value={fmtNum(data.current_state?.fwi)} sub={data.current_state?.stage ?? ''} />
          <Stat label="CM" value={fmtNum(data.current_state?.cm)} />
          <Stat label="FRI" value={fmtNum(data.current_state?.fri)} tone="risk" />
          <Stat label="候选样本" value={s.candidate_pool} sub="去重前" />
          <Stat label="选中样本" value={s.selected_matches} sub="≥45 天间隔" />
          <Stat label="平均随后 30D" value={`${fmtNum(s.avg_fwd_30d_pct)}%`} tone={(s.avg_fwd_30d_pct ?? 0) > 0 ? 'up' : 'risk'} />
          <Stat label="平均随后 90D" value={`${fmtNum(s.avg_fwd_90d_pct)}%`} sub={`上涨占比 ${fmtNum(s.positive_30d_ratio_pct, 1)}%`} tone={(s.avg_fwd_90d_pct ?? 0) > 0 ? 'up' : 'risk'} />
        </div>
        <div className="border-t border-line px-4 py-3 text-[10px] leading-relaxed text-muted">
          <div>特征权重：{Object.entries(data.feature_weights ?? {}).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join(' · ')}</div>
          <div className="mt-1">防泄漏与去重叠：{(data.guards as Record<string, unknown>)?.standardisation as string ?? ''} · 排除最近 {(data.guards as Record<string, unknown>)?.exclude_recent_days as number ?? 90} 天 · 匹配间隔 ≥ {(data.guards as Record<string, unknown>)?.deoverlap_days as number ?? 45} 天 · 至少 {(data.guards as Record<string, unknown>)?.min_dimensions as number ?? 6} 个维度。</div>
          <div className="mt-1 text-amber-400/90">{data.disclaimer}</div>
        </div>
      </Card>
      <Card>
        <CardHeader title="历史相似周期状态" sub={`按相似度排序 · 样本量 ${s.selected_matches} · 收益为该日期之后的真实结果`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-2">历史日期</th><th className="px-4 py-2 text-right">相似度</th><th className="px-4 py-2 text-right">维度</th>
                <th className="px-4 py-2 text-right">当时 FWI</th><th className="px-4 py-2 text-right">CM</th><th className="px-4 py-2 text-right">FRI</th>
                <th className="px-4 py-2 text-right">BTC 价格</th><th className="px-4 py-2 text-right">+30D</th><th className="px-4 py-2 text-right">+90D</th><th className="px-4 py-2 text-right">90D 最大回撤</th></tr>
            </thead>
            <tbody>
              {data.matches.map((m) => (
                <tr key={m.date} className="border-b border-line/50">
                  <td className="px-4 py-2 font-mono text-slate-200">{m.date}<div className="text-[9px] text-muted">{m.stage}</div></td>
                  <td className="px-4 py-2 text-right font-mono text-up">{fmtNum(m.similarity, 1)}%</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{m.dimensions}/9</td>
                  <td className="px-4 py-2 text-right font-mono">{fmtNum(m.fwi)}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{fmtNum(m.cm)}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{fmtNum(m.fri)}</td>
                  <td className="px-4 py-2 text-right font-mono">{fmtMoney(m.btc_price)}</td>
                  <td className={`px-4 py-2 text-right font-mono ${deltaTone(m.fwd_30d_pct ?? 0)}`}>{m.fwd_30d_pct === null ? '—' : `${m.fwd_30d_pct > 0 ? '+' : ''}${fmtNum(m.fwd_30d_pct)}%`}</td>
                  <td className={`px-4 py-2 text-right font-mono ${deltaTone(m.fwd_90d_pct ?? 0)}`}>{m.fwd_90d_pct === null ? '—' : `${m.fwd_90d_pct > 0 ? '+' : ''}${fmtNum(m.fwd_90d_pct)}%`}</td>
                  <td className="px-4 py-2 text-right font-mono text-risk">{fmtNum(m.max_drawdown_90d_pct)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line p-4 text-[10px] text-muted">平均随后 90 日最大回撤 {fmtNum(s.avg_max_drawdown_90d_pct)}% · 历史相似性不构成未来预测，样本量小且窗口重叠，不宣称准确率。</div>
      </Card>
    </div>
  )
}

/* ---------------- Heatmap ---------------- */
function HeatmapPanel() {
  const { data, error } = useHeatmap()
  if (error) return <Card className="p-8 text-center text-risk">温度地图加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center font-mono text-muted">LOADING HEATMAP...</Card>
  const s = data.summary
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="FISH WAVE HEATMAP · 鱼波温度地图" sub={data.method} />
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="资产数" value={s.asset_count} sub={`${s.with_reading} 个有读数`} />
          <Stat label="平均温度" value={fmtNum(s.avg_temperature, 1)} />
          <Stat label="BTC 温度" value={fmtNum(s.btc_temperature, 1)} />
          <Stat label="ETH 温度" value={fmtNum(s.eth_temperature, 1)} />
          <Stat label="山寨平均" value={fmtNum(s.alt_avg_temperature, 1)} sub={`BTC−山寨 ${fmtNum(s.btc_minus_alt, 1)}`} />
          <Stat label="高于 EMA50" value={`${fmtNum(s.above_ema50_pct, 0)}%`} />
          <Stat label="高于 SMA200" value={`${fmtNum(s.above_sma200_pct, 0)}%`} />
        </div>
        <div className="border-t border-line px-4 py-3 text-[11px] text-slate-300">{s.regime_hint}</div>
      </Card>
      <Card>
        <CardHeader title="资产温度格" sub="颜色按五段周期温度映射 · 数据不足的资产明确标记" />
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 lg:grid-cols-5">
          {data.assets.map((a) => {
            const c = a.temperature === null ? '#1E2937' : stageColor(a.temperature)
            return (
              <div key={a.symbol} className="rounded border border-line p-3" style={{ borderLeft: `3px solid ${c}` }}>
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-sm font-semibold text-slate-100">{a.symbol}</span>
                  <span className="font-mono text-lg" style={{ color: c }}>{a.temperature === null ? '—' : fmtNum(a.temperature, 0)}</span>
                </div>
                <div className="mt-1 truncate text-[10px] text-muted">{a.name ?? ''} · #{a.rank ?? '—'}</div>
                <div className="mt-2 space-y-0.5 text-[10px]">
                  <div className="flex justify-between"><span className="text-muted">现价</span><span className="font-mono">{fmtMoney(a.price)}</span></div>
                  <div className="flex justify-between"><span className="text-muted">7D</span><span className={`font-mono ${deltaTone(a.change_7d_pct ?? 0)}`}>{fmtNum(a.change_7d_pct, 1)}%</span></div>
                  <div className="flex justify-between"><span className="text-muted">EMA50</span><span className="font-mono text-muted">{a.dist_ema50_pct === null ? '—' : `${fmtNum(a.dist_ema50_pct, 1)}%`}</span></div>
                  <div className="flex justify-between"><span className="text-muted">SMA200</span><span className="font-mono text-muted">{a.dist_sma200_pct === null ? '—' : `${fmtNum(a.dist_sma200_pct, 1)}%`}</span></div>
                </div>
                <div className={`mt-2 font-mono text-[9px] ${a.status === 'OK' ? 'text-up' : a.status === 'PARTIAL' ? 'text-amber-400' : 'text-risk'}`}>
                  {a.status === 'OK' ? '完整' : a.status === 'PARTIAL' ? '数据不足 200 根 K 线' : '无 K 线数据'} · {a.history_bars} bars
                </div>
              </div>
            )
          })}
        </div>
        <div className="border-t border-line p-4 text-[10px] leading-relaxed text-muted">
          <div className="mb-1">数据来源：{data.source}</div>
          {data.limitations.map((l, i) => <div key={i}>· {l}</div>)}
        </div>
      </Card>
    </div>
  )
}

/* ---------------- Daily report ---------------- */
function ReportPanel() {
  const { data, error } = useReport()
  if (error) return <Card className="p-8 text-center text-risk">报告加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center font-mono text-muted">LOADING REPORT...</Card>
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="FISH WAVE DAILY REPORT · 鱼波每日市场报告"
          sub={`${data.date} · ${data.generated_from}`}
          right={<CopyBtn text={data.full_report} />} />
        <pre className="overflow-x-auto whitespace-pre-wrap p-4 font-sans text-[12px] leading-relaxed text-slate-300">{data.full_report}</pre>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader title="社群短版" sub="适合直接复制发布" right={<CopyBtn text={data.short_report} label="复制短版" />} />
          <pre className="whitespace-pre-wrap p-4 font-sans text-[12px] leading-relaxed text-slate-300">{data.short_report}</pre>
        </Card>
        <Card className="p-4">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">报告生成规则</div>
          <div className="mt-2 space-y-1 text-[11px] leading-relaxed text-muted">
            <div>· 全部数字来自 Python 计算引擎，不由 AI 编造行情。</div>
            <div>· 缺失数据一律显示「—」，不填充、不推测。</div>
            <div>· 最强/最弱因子按归因贡献排序，非主观判断。</div>
            <div>· {data.disclaimer}</div>
            <div>· 模型 {data.model_version} · 公式 {data.formula_version}（未变）</div>
          </div>
        </Card>
      </div>
    </div>
  )
}

/* ---------------- Backtest ---------------- */
function pct(v: number | null | undefined) { return v === null || v === undefined ? '—' : `${fmtNum(v, 2)}%` }
function PerfCell({ s }: { s?: PerfStats }) {
  if (!s || !s.count) return <span className="text-muted">样本不足</span>
  return <span>{pct(s.mean_return_pct)} <span className="text-muted">/ 胜率 {fmtNum(s.win_rate_pct, 0)}% / n={s.count}</span></span>
}

function BacktestPanel() {
  const { data, error } = useBacktest()
  if (error) return <Card className="p-8 text-center text-risk">回测数据加载失败：{error}</Card>
  if (!data) return <Card className="p-8 text-center font-mono text-muted">LOADING BACKTEST...</Card>
  const buckets = data.by_fwi_bucket ?? {}
  const friBuckets = data.by_fri_bucket ?? {}
  const wf = data.walk_forward?.folds ?? []
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="分区间回测 / BUCKET ANALYSIS" sub={`样本 ${data.sample_size} 个交易日 · 未来 7/30/90 日真实收益`} />
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <Stat label="样本外区间" value={data.oos?.rows ?? '—'} sub={`${data.oos?.start ?? ''} → ${data.oos?.end ?? ''}`} />
          <Stat label="OOS FWI 策略 30D" value={pct(data.oos?.fwi_strategy_30d?.mean_return_pct)} sub="固定分阶段仓位规则" tone="up" />
          <Stat label="OOS BTC 持有 30D" value={pct(data.oos?.btc_buy_hold_30d?.mean_return_pct)} sub="基准" />
          <Stat label="近似独立 30D 样本" value={data.sample_overlap?.approx_independent_30d_samples ?? '—'} sub="重叠窗口已去重提示" />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="按 FWI 周期阶段" sub="均值 / 胜率 / 样本数，7D · 30D · 90D" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-line text-[10px] uppercase text-muted"><tr><th className="px-3 py-2">区间</th><th className="px-3 py-2 text-right">7D</th><th className="px-3 py-2 text-right">30D</th><th className="px-3 py-2 text-right">90D</th></tr></thead>
              <tbody>{Object.entries(buckets).map(([k, hs]) => (
                <tr key={k} className="border-b border-line/50"><td className="px-3 py-2 text-slate-200">{k}</td>
                  {['7d', '30d', '90d'].map((h) => <td key={h} className="px-3 py-2 text-right font-mono"><PerfCell s={hs[h]} /></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="按 FRI 风险区间" sub="高风险区间不代表必然下跌，仅作描述" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-line text-[10px] uppercase text-muted"><tr><th className="px-3 py-2">区间</th><th className="px-3 py-2 text-right">7D</th><th className="px-3 py-2 text-right">30D</th><th className="px-3 py-2 text-right">90D</th></tr></thead>
              <tbody>{Object.entries(friBuckets).map(([k, hs]) => (
                <tr key={k} className="border-b border-line/50"><td className="px-3 py-2 text-slate-200">{k}</td>
                  {['7d', '30d', '90d'].map((h) => <td key={h} className="px-3 py-2 text-right font-mono"><PerfCell s={hs[h]} /></td>)}
                </tr>))}</tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Walk-forward 前向检验" sub={data.walk_forward?.method ?? '按时间顺序逐段样本外检验'} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase text-muted"><tr><th className="px-3 py-2">折</th><th className="px-3 py-2">训练区间</th><th className="px-3 py-2">测试区间</th><th className="px-3 py-2 text-right">FWI 策略 30D</th><th className="px-3 py-2 text-right">BTC 持有 30D</th></tr></thead>
            <tbody>{wf.map((f) => (
              <tr key={f.fold} className="border-b border-line/50">
                <td className="px-3 py-2 font-mono text-up">#{f.fold}</td>
                <td className="px-3 py-2 font-mono text-[10px] text-muted">{f.train}</td>
                <td className="px-3 py-2 font-mono text-[10px] text-muted">{f.test}</td>
                <td className="px-3 py-2 text-right font-mono"><PerfCell s={f.fwi_strategy_30d} /></td>
                <td className="px-3 py-2 text-right font-mono"><PerfCell s={f.btc_buy_hold_30d} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <div className="font-mono text-[10px] uppercase tracking-widest text-muted">METHODOLOGY & LIMITATIONS</div>
        <div className="mt-2 grid grid-cols-1 gap-3 text-[11px] leading-relaxed text-muted sm:grid-cols-2">
          <div>
            <div className="mb-1 text-amber-400/90">{data.disclaimer}</div>
            <div>{data.sample_overlap?.note}</div>
            <div className="mt-1">CM 动能转折：{data.cm_turn?.note as string ?? ''}</div>
          </div>
          <div>{(data.limitations ?? []).map((l, i) => <div key={i}>· {l}</div>)}</div>
        </div>
      </Card>
    </div>
  )
}
