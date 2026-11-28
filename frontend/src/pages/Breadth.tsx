import { useAssets, useHistory, useLatest } from '../hooks/useData'
import { Card, CardHeader, Stat } from '../components/Card'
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
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">市场广度 <span className="font-mono text-sm text-muted">/ BREADTH</span></h1>
        <p className="mt-1 text-xs text-muted">TOP-{total} 资产池 · 已排除稳定币、包装资产与杠杆代币</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="B1 高于 EMA50" value={`${((above50 / total) * 100).toFixed(0)}%`} sub={`${above50} / ${total}`} tone={above50 / total > 0.5 ? 'up' : 'risk'} />
        <Stat label="B2 高于 SMA200" value={`${((above200 / total) * 100).toFixed(0)}%`} sub={`${above200} / ${total}`} tone={above200 / total > 0.5 ? 'up' : 'risk'} />
        <Stat label="广度因子分数" value={breadthFactor?.score ?? '—'} sub="Python 计算" />
        <Stat label="BTC / ETH 30D" value={latest ? `${fmtNum(latest.market.btc.change_24h_pct, 1)}% / ${fmtNum(latest.market.eth.change_24h_pct, 1)}%` : '—'} sub="24H 涨跌" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="TOP-N 30日表现" sub="CoinPaprika percent_change_30d" />
          <div className="p-2"><BarChart categories={list.map((a) => a.symbol)} values={list.map((a) => a.change_30d)} height={360} name="30D %" /></div>
        </Card>
        <Card>
          <CardHeader title="广度历史曲线" sub="B1/B2 已聚合进 FWI 广度因子" />
          <div className="p-2">
            {history && history.rows.length > 0
              ? <FwiChart rows={history.rows} days={180} factors />
              : <div className="py-36 text-center font-mono text-muted">NO DATA</div>}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="资产明细" sub={`数据时间 ${assets?.as_of ?? '—'} · 当前成分股回溯存在幸存者偏差`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">资产</th><th className="px-4 py-2 text-right">价格</th><th className="px-4 py-2 text-right">市值</th><th className="px-4 py-2 text-right">30D</th><th className="px-4 py-2 text-center">EMA50</th><th className="px-4 py-2 text-center">SMA200</th><th className="px-4 py-2 text-right">K线数</th></tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.symbol} className="border-b border-line/50 hover:bg-base/30">
                  <td className="px-4 py-2 font-mono text-muted">{a.rank}</td>
                  <td className="px-4 py-2"><span className="font-semibold text-slate-200">{a.symbol}</span> <span className="text-muted">{a.name}</span></td>
                  <td className="px-4 py-2 text-right font-mono">{fmtMoney(a.price)}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{fmtMoney(a.market_cap)}</td>
                  <td className={`px-4 py-2 text-right font-mono ${deltaTone(a.change_30d ?? 0)}`}>{fmtNum(a.change_30d, 1)}%</td>
                  <td className="px-4 py-2 text-center">{a.above_ema50 === null ? '—' : <span className={a.above_ema50 ? 'text-up' : 'text-risk'}>{a.above_ema50 ? '↑' : '↓'}</span>}</td>
                  <td className="px-4 py-2 text-center">{a.above_sma200 === null ? '—' : <span className={a.above_sma200 ? 'text-up' : 'text-risk'}>{a.above_sma200 ? '↑' : '↓'}</span>}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{a.history_bars}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="rounded border border-line bg-panel/50 p-4 text-[11px] leading-relaxed text-muted">
        广度 EMA50/SMA200 使用 Binance 现货 1D K 线计算（3 年历史）。TOP-N 名单来自 CoinPaprika 当前排名，
        按当前成分回溯会存在幸存者偏差。TOTAL3 不可免费获取，B4 使用 TOP-N 等权收益相对 BTC 的强弱作为代理。
        <span className="text-slate-300"> FWI 2.0 提示：</span>资产级温度、EMA50/SMA200 偏离与 BTC / 山寨对比见
        <a href="#/cycle" className="text-up hover:underline"> 周期分析 · 温度地图</a>；历史成分无法免费回溯，本站不伪造历史名单。
      </div>
    </div>
  )
}
