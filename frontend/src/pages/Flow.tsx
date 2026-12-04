import { useLatest, useMarket } from '../hooks/useData'
import { Card, CardHeader, Stat, Bar } from '../components/Card'
import PageHeader from '../components/PageHeader'
import { fmtMoney, fmtNum } from '../utils/format'

export default function Flow() {
  const { data: latest } = useLatest()
  const { data: market } = useMarket()
  const flow = latest?.factors?.spot_flow
  const lev = latest?.factors?.leverage

  const sub = (key: string) => flow?.sub_indicators?.[key]
  const lsub = (key: string) => lev?.sub_indicators?.[key]

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="资金结构" en="FLOW & LEVERAGE" sub="现货资金 · 合约持仓 · 资金费率" />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="现货资金因子" value={flow?.score ?? '—'} sub="0—100" />
        <Stat label="杠杆风险因子" value={lev?.score ?? '—'} sub="0—100" tone="risk" />
        <Stat label="BTC 24H 现货量" value={fmtMoney(latest?.market.btc.volume_24h_quote)} sub={latest?.market.btc.source ?? '—'} />
        <Stat label="ETH 24H 现货量" value={fmtMoney(latest?.market.eth.volume_24h_quote)} sub={latest?.market.eth.source ?? '—'} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="现货资金" sub="主动买卖量代理（单所）" />
          <div className="space-y-2.5 p-4 sm:p-5">
            <SubRow code="S1" label="BTC 主动买卖" d={sub('S1')} />
            <SubRow code="S2" label="ETH 主动买卖" d={sub('S2')} />
            <SubRow code="S3" label="BTC+ETH 现货量变化" d={sub('S3')} />
            <SubRow code="S4" label="市场成交量代理" d={sub('S4')} />
          </div>
        </Card>
        <Card>
          <CardHeader title="杠杆与持仓" sub="USDT 永续 · 公共统计口径" />
          <div className="space-y-2.5 p-4 sm:p-5">
            <SubRow code="L1" label="OI 历史水平" d={lsub('L1')} color="#F0AD4E" />
            <SubRow code="L2" label="OI 加权资金费率" d={lsub('L2')} color="#F0AD4E" />
            <SubRow code="L3" label="合约 / 现货量比" d={lsub('L3')} color="#F0AD4E" />
            <SubRow code="L4" label="资金费率极端度" d={lsub('L4')} color="#F0AD4E" />
          </div>
        </Card>
      </div>

      <Card>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 sm:px-5">
            <div>
              <span className="text-[12.5px] font-medium text-slate-100">跨交易所交叉验证</span>
              <span className="ml-2 text-[10.5px] text-dim">来源分别标注，不混合</span>
            </div>
            <span className="text-[11px] text-dim transition-transform group-open:rotate-180">⌄</span>
          </summary>
          <div className="overflow-x-auto border-t border-line/70">
            <table className="w-full min-w-[560px] text-left text-[12px]">
              <thead className="border-b border-line/70 text-[10px] uppercase tracking-wider text-dim">
                <tr><th className="px-4 py-2.5">交易所</th><th className="px-4 py-2.5 text-right">BTC 最新价</th><th className="px-4 py-2.5 text-right">资金费率</th><th className="px-4 py-2.5 text-right">K 线数</th><th className="px-4 py-2.5 text-right">状态</th></tr>
              </thead>
              <tbody>
                {(market?.cross_check ?? []).map((c) => (
                  <tr key={c.source} className="border-b border-line/40">
                    <td className="px-4 py-2.5 font-medium text-slate-200">{c.source}</td>
                    <td className="px-4 py-2.5 text-right num">${fmtNum(c.last_price)}</td>
                    <td className="px-4 py-2.5 text-right num">{c.funding_rate === null || c.funding_rate === undefined ? '—' : `${(c.funding_rate * 100).toFixed(4)}%`}</td>
                    <td className="px-4 py-2.5 text-right num text-dim">{c.kline_bars ?? '—'}</td>
                    <td className={`px-4 py-2.5 text-right num text-[10.5px] ${c.available ? 'text-up' : 'text-risk'}`}>{c.available ? '正常' : '异常'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <details className="rounded-xl border border-amber/20 bg-amber/[0.04] px-4 py-3 text-[10.5px] leading-relaxed text-muted">
        <summary className="cursor-pointer list-none text-amber/90">口径说明</summary>
        <div className="mt-2 space-y-1">
          <div>· 主动买卖量为 Binance 单所 taker 成交代理，不是全市场真实 CVD。</div>
          <div>· OI 与资金费率取公共永续合约统计（日线可回溯约 2.7 年）；某一子指标样本不足时该子项留空，不改用估算值。</div>
          <div>· 资金费率上升仅代表杠杆拥挤度上升，不代表方向。</div>
        </div>
      </details>
    </div>
  )
}

function SubRow({ code, label, d, color = '#16C7A0' }: { code: string; label: string; d?: { raw_latest: number | null; score_latest: number | null; weight: number }; color?: string }) {
  return (
    <div className="rounded-xl border border-line/60 bg-elev/25 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="num text-[10px] text-up/80">{code}</span>
            <span className="truncate text-[12px] text-slate-300">{label}</span>
            <span className="num shrink-0 text-[9.5px] text-dim">w={(d?.weight ?? 0).toFixed(2)}</span>
          </div>
          <div className="mt-1.5"><Bar value={d?.score_latest ?? null} color={color} height="h-1" /></div>
        </div>
        <div className="shrink-0 text-right">
          <div className="num text-[15px] text-slate-100">{d?.score_latest === null || d?.score_latest === undefined
            ? <span className="text-[10px] text-dim">样本不足</span>
            : fmtNum(d.score_latest, 1)}</div>
          <div className="num text-[9px] text-dim">raw {d?.raw_latest === null || d?.raw_latest === undefined ? '—' : fmtNum(d.raw_latest, 3)}</div>
        </div>
      </div>
    </div>
  )
}
