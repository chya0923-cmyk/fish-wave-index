import { useMethodology, useModelVersions } from '../hooks/useData'
import { Card, CardHeader, StatePill } from '../components/Card'

const FACTOR_DESC: Record<string, string> = {
  trend: 'BTC/ETH 均线结构、趋势斜率与整体市场总市值趋势，综合价格位置与均线方向，而非只看是否站上均线。',
  breadth: 'TOP20 中高于 EMA50 / SMA200 的比例、30 日上涨比例，以及山寨相对 BTC 的强弱代理。',
  spot_flow: 'BTC/ETH 现货主动买卖量代理、成交量变化。仅代表单一交易所成交，不等于全市场真实 CVD。',
  leverage: 'OI 相对历史水平、OI 加权资金费率、合约/现货量比、资金费率极端度。OI 上升需结合资金费率判断拥挤方向。',
  valuation: '恐惧贪婪指数、BTC 相对 200 日/200 周均线偏离、长期收益与波动率代理。不使用付费链上估值数据。',
}
const FRI_NOTES: Record<string, string> = {
  L: '杠杆拥挤：来自杠杆风险因子（OI + 资金费率 + 合约/现货量比）',
  R: '波动异常：30 日年化已实现波动率相对过去 1 年的滚动百分位',
  D: '回撤压力：相对 90 日高点的回撤，转换为滚动百分位',
  Q: '流动性压力代理：BTC 现货成交量相对 30 日均值的变化（不是订单簿深度）',
}

export default function Methodology() {
  const { data: m, error } = useMethodology()
  const { data: mv } = useModelVersions()
  if (error) return <Card className="p-8 text-center text-risk">模型说明加载失败：{error}</Card>
  if (!m) return <Card className="p-8 text-center font-mono text-muted">LOADING METHODOLOGY...</Card>

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">模型说明 <span className="font-mono text-sm text-muted">/ METHODOLOGY</span></h1>
        <p className="mt-1 text-xs text-muted">{m.brand.name} · {m.brand.slogan_cn}</p>
      </div>

      <Card className="p-5">
        <div className="font-mono text-[10px] uppercase tracking-widest text-muted">01 · 设计初衷</div>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{m.purpose}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          鱼波不是行情网站，也不是价格预测工具。它把趋势、广度、资金、杠杆与情绪五类公开数据压缩成一个 0—100 的「周期温度」，
          让用户快速判断市场处于什么状态、状态在改善还是恶化、风险是否聚集。任何周期阶段都不代表价格必然上涨或下跌。
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">02 · FWI 周期温度</div>
          <div className="mt-3 rounded border border-up/30 bg-up/5 p-3 font-mono text-sm text-up">{m.fwi_formula}</div>
          <div className="mt-3 space-y-1">
            {Object.entries(m.factor_weights).map(([k, w]) => (
              <div key={k} className="flex justify-between text-xs"><span className="text-slate-300">{({ trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' } as Record<string, string>)[k]}</span><span className="font-mono text-muted">{(w * 100).toFixed(0)}%</span></div>
            ))}
          </div>
          <div className="mt-3 text-[10px] text-muted">范围 0—100 · 权重自 1.0.0 起未变化</div>
        </Card>
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">03 · CM 周期动能</div>
          <div className="mt-3 rounded border border-neutral/30 bg-neutral/5 p-3 font-mono text-xs leading-relaxed text-neutral">{m.cm_formula}</div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">正值表示周期状态正在改善，负值表示恶化。Z 分数使用过去 90 日滚动窗口（仅历史数据），tanh 保证结果严格落在 −100…+100。</p>
        </Card>
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">04 · FRI 风险指数</div>
          <div className="mt-3 rounded border border-risk/30 bg-risk/5 p-3 font-mono text-xs leading-relaxed text-risk">{m.fri_formula}</div>
          <div className="mt-3 space-y-1">
            {Object.entries(FRI_NOTES).map(([k, v]) => <div key={k} className="text-[10px] leading-relaxed text-muted"><span className="font-mono text-slate-300">{k}</span> · {v}</div>)}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="05 · 五大因子与子指标权重" sub="每个子指标先转 0—100，再按权重合成因子" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><tr><th className="px-4 py-2">因子</th><th className="px-4 py-2">解释</th><th className="px-4 py-2">子指标权重</th></tr></thead>
            <tbody>{Object.entries(m.sub_weights).map(([k, subs]) => (
              <tr key={k} className="border-b border-line/50 align-top">
                <td className="px-4 py-3 font-semibold text-slate-200">{({ trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' } as Record<string, string>)[k]}<div className="font-mono text-[9px] text-muted">{k}</div></td>
                <td className="px-4 py-3 text-[11px] leading-relaxed text-muted">{FACTOR_DESC[k]}</td>
                <td className="px-4 py-3 font-mono text-[10px] text-slate-300">{Object.entries(subs).map(([c, w]) => `${c} ${(w * 100).toFixed(0)}%`).join(' · ')}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">06 · 标准化方法</div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{m.normalisation}</p>
          <div className="mt-3 font-mono text-[10px] uppercase tracking-widest text-muted">07 · 数据缺失处理</div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{m.missing_data}</p>
          <div className="mt-3 space-y-1 text-[10px] text-muted">
            {m.publish_conditions.map((c, i) => <div key={i}>· {c}</div>)}
          </div>
        </Card>
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">08 · 三态数据质量体系</div>
          <div className="mt-2 space-y-2">
            {Object.entries(m.status_dimensions).map(([k, v]) => (
              <div key={k} className="rounded border border-line bg-base/30 p-2">
                <div className="font-mono text-[10px] text-up">{k}</div>
                <div className="mt-0.5 text-[10px] text-muted">{v}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-muted">三态相互独立：覆盖率高不代表已预热，模型 NORMAL 也不代表无 API 告警。</p>
        </Card>
      </div>

      <Card>
        <CardHeader title="09 · 周期阶段定义" sub="阶段结合指数变化方向判断，分数本身不是买卖信号" />
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">
          {m.stages.map((s, i) => (
            <div key={s.en} className="rounded border border-line bg-base/30 p-3">
              <div className="font-mono text-[10px] text-muted">{s.range[0]} — {s.range[1]}</div>
              <div className="mt-1 text-sm font-semibold" style={{ color: ['#2F5D8A', '#4A90D9', '#16A085', '#2FB57A', '#E05A5A'][i] }}>{s.cn}</div>
              <div className="font-mono text-[9px] text-muted">{s.en}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">10 · 数据来源</div>
          <div className="mt-2 space-y-1">{m.data_sources.map((s, i) => <div key={i} className="text-[11px] text-slate-300">· {s}</div>)}</div>
          <div className="mt-3 font-mono text-[10px] uppercase tracking-widest text-muted">11 · 回测方法</div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">{m.backtest}</p>
        </Card>
        <Card className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-muted">12 · 当前模型局限性</div>
          <div className="mt-2 space-y-1">{m.limitations.map((l, i) => <div key={i} className="text-[11px] leading-relaxed text-muted">· {l}</div>)}</div>
        </Card>
      </div>

      <Card>
        <CardHeader title="13 · 模型版本记录" sub={mv?.policy ?? '公式变更必须留痕'} right={<StatePill status={m.model_version} />} />
        <div className="space-y-3 p-4">
          {(mv?.history ?? m.version_history).map((v) => (
            <div key={v.version} className="rounded border border-line bg-base/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm text-slate-100">{v.version}</span>
                <div className="flex gap-2 font-mono text-[9px]">
                  <span className="rounded border border-line px-1.5 py-0.5 text-muted">{v.released}</span>
                  <span className={`rounded border px-1.5 py-0.5 ${v.formula_changed ? 'border-risk/40 text-risk' : 'border-up/40 text-up'}`}>{v.formula_changed ? '公式变更' : '公式未变'}</span>
                  <span className="rounded border border-line px-1.5 py-0.5 text-muted">{v.history_restated ? '历史重述' : '历史未重述'}</span>
                </div>
              </div>
              <div className="mt-2 text-[11px] leading-relaxed text-slate-300">{v.summary}</div>
              {v.changes && <div className="mt-2 grid grid-cols-1 gap-0.5 sm:grid-cols-2">{v.changes.map((c, i) => <div key={i} className="text-[10px] text-muted">· {c}</div>)}</div>}
            </div>
          ))}
          <div className="text-[10px] text-muted">
            当前平台 {mv?.current_model_version ?? m.model_version} · 公式 {mv?.current_formula_version ?? m.formula_version}。
            核心公式未改动，历史读数不重算、不覆盖；history.json 采用合并保护并保留年度分片。
          </div>
        </div>
      </Card>
    </div>
  )
}
