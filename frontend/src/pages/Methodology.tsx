import type { ReactNode } from 'react'
import { useMethodology, useModelVersions } from '../hooks/useData'
import { Card, StatePill } from '../components/Card'
import PageHeader from '../components/PageHeader'
import { STAGE_COLORS } from '../components/Gauge'

const FACTOR_DESC: Record<string, string> = {
  trend: 'BTC/ETH 均线结构、趋势斜率与整体市场总市值趋势。',
  breadth: 'TOP20 中高于 EMA50 / SMA200 的比例、30 日上涨比例，以及山寨相对 BTC 的强弱。',
  spot_flow: 'BTC/ETH 现货主动买卖量代理与成交量变化。单所代理，不等于全市场 CVD。',
  leverage: 'OI 相对历史水平、OI 加权资金费率、合约/现货量比、资金费率极端度。',
  valuation: '恐惧贪婪指数、BTC 相对 200 日/200 周均线偏离、长期收益与波动率代理。',
}
const FRI_NOTES: Record<string, string> = {
  L: '杠杆拥挤：OI + 资金费率 + 合约/现货量比',
  R: '波动异常：30 日年化波动率相对过去 1 年百分位',
  D: '回撤压力：相对 90 日高点的回撤百分位',
  Q: '流动性压力：BTC 现货量相对 30 日均值（非订单簿深度）',
}
const F_CN: Record<string, string> = { trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' }

export default function Methodology() {
  const { data: m, error } = useMethodology()
  const { data: mv } = useModelVersions()
  if (error) return <Card className="p-8 text-center text-risk">模型说明加载失败：{error}</Card>
  if (!m) return <Card className="p-8 text-center text-[12px] text-dim">加载中…</Card>

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="模型说明" en="METHODOLOGY" sub={`${m.brand.name} · ${m.brand.slogan_cn}`} />

      <Card className="p-5 sm:p-6">
        <p className="text-[13px] leading-relaxed text-slate-300">{m.purpose}</p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          鱼波把趋势、广度、资金、杠杆与情绪五类公开数据压缩成一个 0—100 的周期温度，用于判断市场状态与其改善/恶化方向。
          任何阶段都不代表价格必然上涨或下跌。
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Card className="p-5">
          <div className="eyebrow">FWI · 周期温度</div>
          <div className="mt-3 rounded-lg border border-up/25 bg-up/[0.06] p-3 num text-[12px] leading-relaxed text-up">{m.fwi_formula}</div>
          <div className="mt-3 space-y-1">
            {Object.entries(m.factor_weights).map(([k, w]) => (
              <div key={k} className="flex justify-between text-[11.5px]"><span className="text-slate-300">{F_CN[k]}</span><span className="num text-muted">{(w * 100).toFixed(0)}%</span></div>
            ))}
          </div>
          <div className="mt-2 text-[10px] text-dim">范围 0—100 · 权重自 1.0.0 起未变</div>
        </Card>
        <Card className="p-5">
          <div className="eyebrow">CM · 周期动能</div>
          <div className="mt-3 rounded-lg border border-blue/25 bg-blue/[0.06] p-3 num text-[11px] leading-relaxed text-blue">{m.cm_formula}</div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">正值表示周期改善，负值表示恶化。Z 分数使用过去 90 日滚动窗口，tanh 保证落在 −100…+100。</p>
        </Card>
        <Card className="p-5">
          <div className="eyebrow">FRI · 风险指数</div>
          <div className="mt-3 rounded-lg border border-risk/25 bg-risk/[0.06] p-3 num text-[11px] leading-relaxed text-risk">{m.fri_formula}</div>
          <div className="mt-3 space-y-1">{Object.entries(FRI_NOTES).map(([k, v]) => <div key={k} className="text-[10px] leading-relaxed text-muted"><span className="num text-slate-300">{k}</span> · {v}</div>)}</div>
        </Card>
      </div>

      <Section title="五大因子与子指标" sub="每个子指标先转 0—100，再按权重合成因子">
        <div className="space-y-2.5">
          {Object.entries(m.sub_weights).map(([k, subs]) => (
            <div key={k} className="rounded-xl border border-line/60 bg-elev/25 p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[12px] font-medium text-slate-200">{F_CN[k]} <span className="num text-[9.5px] text-dim">{k}</span></span>
                <span className="num text-[10px] text-dim">{Object.entries(subs).map(([c, w]) => `${c} ${(w * 100).toFixed(0)}%`).join(' · ')}</span>
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{FACTOR_DESC[k]}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="标准化与缺失处理" sub="滚动百分位 · 缺失不填零">
        <div className="space-y-2 text-[11.5px] leading-relaxed text-slate-300">
          <p>{m.normalisation}</p>
          <p>{m.missing_data}</p>
          <div className="mt-2 space-y-1 text-[10.5px] text-muted">{m.publish_conditions.map((c, i) => <div key={i}>· {c}</div>)}</div>
        </div>
      </Section>

      <Section title="周期阶段定义" sub="阶段结合变化方向判断，分数不是买卖信号">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {m.stages.map((s, i) => (
            <div key={s.en} className="rounded-xl border border-line/60 bg-elev/25 p-3">
              <div className="num text-[9.5px] text-dim">{s.range[0]} — {s.range[1]}</div>
              <div className="mt-1 text-[13px] font-medium" style={{ color: STAGE_COLORS[i] }}>{s.cn}</div>
              <div className="font-mono text-[8.5px] tracking-wider text-dim">{s.en}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="数据质量三态" sub="MODEL / COVERAGE / HISTORY 相互独立">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {Object.entries(m.status_dimensions).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-line/60 bg-elev/25 p-3">
              <div className="num text-[10px] text-up">{k}</div>
              <div className="mt-1 text-[10px] leading-relaxed text-muted">{v}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-dim">覆盖率高不代表已预热，模型正常也不代表无数据源告警。</p>
      </Section>

      <Section title="数据来源与回测" sub="免费公开接口 · Walk-forward">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-dim">数据来源</div>
            <div className="mt-1.5 space-y-1">{m.data_sources.map((s, i) => <div key={i} className="text-[11px] text-slate-300">· {s}</div>)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-dim">回测方法</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{m.backtest}</p>
          </div>
        </div>
      </Section>

      <Section title="模型局限性" sub="必须了解的边界">
        <div className="space-y-1">{m.limitations.map((l, i) => <div key={i} className="text-[11px] leading-relaxed text-muted">· {l}</div>)}</div>
      </Section>

      <Section title="版本记录" sub={mv?.policy ?? '公式变更必须留痕'} right={<StatePill status={m.model_version} />}>
        <div className="space-y-2.5">
          {(mv?.history ?? m.version_history).map((v) => (
            <div key={v.version} className="rounded-xl border border-line/60 bg-elev/25 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="num text-[12.5px] text-slate-100">{v.version}</span>
                <div className="flex gap-1.5 text-[9px]">
                  <span className="rounded-full border border-line/70 px-2 py-0.5 num text-dim">{v.released}</span>
                  <span className={`rounded-full border px-2 py-0.5 ${v.formula_changed ? 'border-risk/40 text-risk' : 'border-up/40 text-up'}`}>{v.formula_changed ? '公式变更' : '公式未变'}</span>
                  <span className="rounded-full border border-line/70 px-2 py-0.5 text-dim">{v.history_restated ? '历史重述' : '历史未重述'}</span>
                </div>
              </div>
              <div className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{v.summary}</div>
              {v.changes && <div className="mt-1.5 grid grid-cols-1 gap-0.5 sm:grid-cols-2">{v.changes.map((c, i) => <div key={i} className="text-[10px] text-dim">· {c}</div>)}</div>}
            </div>
          ))}
        </div>
        <div className="mt-3 text-[10px] leading-relaxed text-dim">
          当前平台 {mv?.current_model_version ?? m.model_version} · 公式 {mv?.current_formula_version ?? m.formula_version}。历史读数不重算、不覆盖。
        </div>
      </Section>
    </div>
  )
}

function Section({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <details className="surface group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[12.5px] font-medium text-slate-100">{title}</h2>
          {sub && <p className="mt-0.5 text-[10.5px] text-muted">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {right}
          <span className="text-[11px] text-dim transition-transform group-open:rotate-180">⌄</span>
        </div>
      </summary>
      <div className="border-t border-line/70 px-4 py-4 sm:px-5">{children}</div>
    </details>
  )
}
