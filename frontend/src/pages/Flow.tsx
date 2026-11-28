import { useLatest, useMarket } from '../hooks/useData'
import { Card, CardHeader, Stat } from '../components/Card'
import { fmtMoney, fmtNum } from '../utils/format'

export default function Flow() {
  const { data: latest } = useLatest()
  const { data: market } = useMarket()
  const flow = latest?.factors?.spot_flow
  const lev = latest?.factors?.leverage

  const sub = (key: string) => flow?.sub_indicators?.[key]
  const lsub = (key: string) => lev?.sub_indicators?.[key]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">资金结构 <span className="font-mono text-sm text-muted">/ FLOW & LEVERAGE</span></h1>
        <p className="mt-1 text-xs text-muted">现货主动买卖代理 · 合约持仓 · 资金费率 · 明确标注数据口径</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="现货资金因子" value={flow?.score ?? '—'} sub="S1-S4 加权" />
        <Stat label="杠杆风险因子" value={lev?.score ?? '—'} sub="L1-L4 加权" tone="risk" />
        <Stat label="BTC 24H 现货量" value={fmtMoney(latest?.market.btc.volume_24h_quote)} sub="Binance" />
        <Stat label="ETH 24H 现货量" value={fmtMoney(latest?.market.eth.volume_24h_quote)} sub="Binance" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="现货主动买卖量代理" sub="2 × taker_buy / total_volume − 1，Binance 单所代理" />
          <div className="space-y-3 p-4">
            <SubRow code="S1" label="BTC 主动买卖代理" d={sub('S1')} />
            <SubRow code="S2" label="ETH 主动买卖代理" d={sub('S2')} />
            <SubRow code="S3" label="BTC+ETH 现货量变化" d={sub('S3')} />
            <SubRow code="S4" label="市场成交量代理" d={sub('S4')} />
          </div>
        </Card>
        <Card>
          <CardHeader title="杠杆与持仓" sub="Binance USDT-M 永续合约" />
          <div className="space-y-3 p-4">
            <SubRow code="L1" label="OI 历史水平" d={lsub('L1')} />
            <SubRow code="L2" label="OI 加权资金费率" d={lsub('L2')} />
            <SubRow code="L3" label="合约/现货量比" d={lsub('L3')} />
            <SubRow code="L4" label="资金费率极端度" d={lsub('L4')} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="跨交易所交叉验证" sub="不同交易所数据分别标注，不与 Binance 指标混合" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-2">交易所</th><th className="px-4 py-2 text-right">BTC 最新价</th><th className="px-4 py-2 text-right">资金费率</th><th className="px-4 py-2 text-right">K线数</th><th className="px-4 py-2 text-right">状态</th></tr>
            </thead>
            <tbody>
              {(market?.cross_check ?? []).map((c) => (
                <tr key={c.source} className="border-b border-line/50">
                  <td className="px-4 py-2 font-semibold text-slate-200">{c.source}</td>
                  <td className="px-4 py-2 text-right font-mono">${fmtNum(c.last_price)}</td>
                  <td className="px-4 py-2 text-right font-mono">{c.funding_rate === null || c.funding_rate === undefined ? '—' : `${(c.funding_rate * 100).toFixed(4)}%`}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{c.kline_bars ?? '—'}</td>
                  <td className={`px-4 py-2 text-right ${c.available ? 'text-up' : 'text-risk'}`}>{c.available ? 'OK' : 'ERROR'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="rounded border border-amber-500/30 bg-amber-500/5 p-4 text-[11px] leading-relaxed text-muted">
        <span className="font-mono text-amber-400">口径声明</span> · 主动买卖量为 Binance 单一交易所 taker 成交代理，
        <strong className="text-slate-300"> 不是全市场真实 CVD</strong>。OI 免费历史仅覆盖最近约 30 天（1h 聚合），
        L1 百分位基于可得样本，不伪造 3 年 OI 历史。资金费率上升不代表利空，仅代表杠杆拥挤度上升。
        <span className="text-slate-300"> FWI 2.0 提示：</span>各因子对 FWI 变化的精确数学归因见
        <a href="#/cycle" className="text-up hover:underline"> 周期分析 · 变化归因</a>。
      </div>
    </div>
  )
}

function SubRow({ code, label, d }: { code: string; label: string; d?: { raw_latest: number | null; score_latest: number | null; weight: number } }) {
  return (
    <div className="flex items-center justify-between rounded border border-line bg-base/30 px-3 py-2">
      <div><span className="mr-2 font-mono text-[10px] text-up">{code}</span><span className="text-xs text-slate-300">{label}</span><span className="ml-2 text-[10px] text-muted">w={(d?.weight ?? 0).toFixed(2)}</span></div>
      <div className="text-right font-mono"><div className="text-sm text-slate-200">{d?.score_latest ?? '—'}</div><div className="text-[9px] text-muted">raw {d?.raw_latest === null || d?.raw_latest === undefined ? '—' : fmtNum(d.raw_latest, 4)}</div></div>
    </div>
  )
}
