import { useAssets, useHistory, useLatest } from '../hooks/useData'
import { Card, CardHeader, Stat } from '../components/Card'
import PageHeader from '../components/PageHeader'
import BarChart from '../charts/BarChart'
import FwiChart from '../charts/FwiChart'
import { fmtMoney, fmtNum, deltaTone } from '../utils/format'

export default function Breadth() {
  const { data: assets } = useAssets()
  const { data: history } = useHistory()
  const { data: latest } = useLatest()

  const list = assets?.assets ?? []
  const above50 = list.filter((a) => a.above_ema50 === true).length
  const above200 = list.filter((a) => a.above_sma200 === true).length
  const total = list.length || 1
  const breadthFactor = latest?.factors?.breadth

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="市场广度" en="BREADTH" sub={`TOP-${total} 资产池 · 均线结构与涨跌分布`} />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="高于 EMA50" value={`${((above50 / total) * 100).toFixed(0)}%`} sub={`${above50} / ${total}`} tone={above50 / total > 0.5 ? 'up' : 'risk'} />
        <Stat label="高于 SMA200" value={`${((above200 / total) * 100).toFixed(0)}%`} sub={`${above200} / ${total}`} tone={above200 / total > 0.5 ? 'up' : 'risk'} />
        <Stat label="广度因子" value={breadthFactor?.score ?? '—'} sub="周期评分 0—100" />
        <Stat dense label="BTC / ETH 24H" value={latest ? `${fmtNum(latest.market.btc.change_24h_pct, 1)}% / ${fmtNum(latest.market.eth.change_24h_pct, 1)}%` : '—'} sub="涨跌幅" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="TOP-N 30 日表现" sub="按市值排序" />
          <div className="p-2"><BarChart categories={list.map((a) => a.symbol)} values={list.map((a) => a.change_30d)} height={340} name="30D %" /></div>
        </Card>
        <Card>
          <CardHeader title="广度与 FWI 历史" sub="180 日 · 广度因子与 FWI" />
          <div className="p-2">
            {history && history.rows.length > 0
              ? <FwiChart rows={history.rows} days={180} factorKeys={['breadth']} height={340} />
              : <div className="py-32 text-center text-[12px] text-dim">暂无数据</div>}
          </div>
        </Card>
      </div>

      <Card>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 sm:px-5">
            <div>
              <span className="text-[12.5px] font-medium text-slate-100">资产明细</span>
              <span className="ml-2 text-[10.5px] text-dim">{list.length} 个资产 · {assets?.as_of?.slice(0, 10) ?? '—'}</span>
            </div>
            <span className="text-[11px] text-dim transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="overflow-x-auto border-t border-line/70">
            <table className="w-full min-w-[680px] text-left text-[12px]">
              <thead className="border-b border-line/70 text-[10px] uppercase tracking-wider text-dim">
                <tr><th className="px-4 py-2.5">#</th><th className="px-4 py-2.5">资产</th><th className="px-4 py-2.5 text-right">价格</th><th className="px-4 py-2.5 text-right">市值</th><th className="px-4 py-2.5 text-right">30D</th><th className="px-4 py-2.5 text-center">EMA50</th><th className="px-4 py-2.5 text-center">SMA200</th></tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.symbol} className="border-b border-line/40 hover:bg-elev/30">
                    <td className="px-4 py-2.5 num text-dim">{a.rank}</td>
                    <td className="px-4 py-2.5"><span className="num font-medium text-slate-200">{a.symbol}</span> <span className="text-[10.5px] text-dim">{a.name}</span></td>
                    <td className="px-4 py-2.5 text-right num">{fmtMoney(a.price)}</td>
                    <td className="px-4 py-2.5 text-right num text-muted">{fmtMoney(a.market_cap)}</td>
                    <td className={`px-4 py-2.5 text-right num ${deltaTone(a.change_30d ?? 0)}`}>{fmtNum(a.change_30d, 1)}%</td>
                    <td className="px-4 py-2.5 text-center">{a.above_ema50 === null ? '—' : <span className={a.above_ema50 ? 'text-up' : 'text-risk'}>{a.above_ema50 ? '↑' : '↓'}</span>}</td>
                    <td className="px-4 py-2.5 text-center">{a.above_sma200 === null ? '—' : <span className={a.above_sma200 ? 'text-up' : 'text-risk'}>{a.above_sma200 ? '↑' : '↓'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <p className="px-1 text-[10px] leading-relaxed text-dim">
        均线占比基于 Binance 现货日线；TOP-N 为当前市值排名，回溯存在幸存者偏差。详细口径见「数据来源」。
      </p>
    </div>
  )
}
