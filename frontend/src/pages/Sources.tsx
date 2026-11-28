import { useDataStatus, useMarket, useLatest } from '../hooks/useData'
import { Card, CardHeader, Stat } from '../components/Card'
import { fmtMoney } from '../utils/format'

const SOURCE_DOCS = [
  { name: 'Binance', url: 'https://developers.binance.com/docs/binance-spot-api-docs', role: '现货 K 线 / taker 买卖代理 / 永续资金费率 / OI / 合约量', key: false, limit: 'OI 免费历史约 30 天（1h 聚合）' },
  { name: 'Bybit', url: 'https://bybit-exchange.github.io/docs/v5/market', role: 'BTC 行情交叉验证', key: false, limit: '仅辅助验证，不与主指标混合' },
  { name: 'OKX', url: 'https://www.okx.com/docs-v5/en/', role: 'BTC 行情 / 资金费率交叉验证', key: false, limit: '仅辅助验证，不与主指标混合' },
  { name: 'CoinPaprika', url: 'https://docs.coinpaprika.com/', role: '总市值 / 成交量 / BTC 占比 / TOP20 名单 / 30 日表现', key: false, limit: '免费历史最多约 90 天；当前成分回溯有幸存者偏差' },
  { name: 'Alternative.me', url: 'https://api.alternative.me/fng/', role: '恐惧贪婪指数及历史', key: false, limit: '每日更新，有速率限制' },
]

export default function Sources() {
  const { data: status } = useDataStatus()
  const { data: market } = useMarket()
  const { data: latest } = useLatest()

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">数据来源 <span className="font-mono text-sm text-muted">/ DATA SOURCES</span></h1>
        <p className="mt-1 text-xs text-muted">全部使用免费公开接口 · 无 API Key · 无付费数据</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="计算状态" value={status?.computation_status ?? '—'} sub={status?.fwi_status ?? ''} />
        <Stat label="有效因子" value={`${status?.valid_factor_count ?? 0}/5`} sub={status?.valid_factors?.join(', ') ?? ''} />
        <Stat label="原始指标数" value={status?.raw_indicator_count ?? '—'} sub="含全部子指标" />
        <Stat label="历史区间" value={status?.history_start ? `${status.history_start}` : '—'} sub={status?.history_end ? `→ ${status.history_end}` : ''} />
      </div>

      <Card>
        <CardHeader title="接口运行状态" sub={`实际数据时间 ${status?.as_of ?? '—'} · 生成于 ${status?.generated_at ?? '—'}`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-2">数据源</th><th className="px-4 py-2">状态</th><th className="px-4 py-2 text-right">最近成功</th><th className="px-4 py-2 text-right">请求数</th><th className="px-4 py-2">说明 / 限制</th></tr>
            </thead>
            <tbody>
              {(status?.sources ?? []).map((s) => (
                <tr key={s.source} className="border-b border-line/50">
                  <td className="px-4 py-2 font-semibold text-slate-200">{s.source}</td>
                  <td className="px-4 py-2"><span className={`font-mono ${s.status === 'ok' ? 'text-up' : s.status === 'unavailable' ? 'text-muted' : 'text-risk'}`}>{s.status.toUpperCase()}</span></td>
                  <td className="px-4 py-2 text-right font-mono text-[10px] text-muted">{s.last_success ? new Date(s.last_success).toLocaleString('zh-CN', { hour12: false }) : '—'}</td>
                  <td className="px-4 py-2 text-right font-mono text-muted">{s.request_count}</td>
                  <td className="px-4 py-2 text-[10px] text-muted">{s.notes || s.last_error || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="数据字典与口径" sub="所有指标均可追溯至原始接口" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><tr><th className="px-4 py-2">数据源</th><th className="px-4 py-2">用途</th><th className="px-4 py-2 text-center">API Key</th><th className="px-4 py-2">历史覆盖 / 限制</th></tr></thead>
            <tbody>
              {SOURCE_DOCS.map((s) => (
                <tr key={s.name} className="border-b border-line/50">
                  <td className="px-4 py-2"><a href={s.url} target="_blank" rel="noreferrer" className="font-semibold text-neutral hover:underline">{s.name} ↗</a></td>
                  <td className="px-4 py-2 text-muted">{s.role}</td>
                  <td className="px-4 py-2 text-center font-mono text-up">NO</td>
                  <td className="px-4 py-2 text-[10px] text-amber-400/80">{s.limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="代理指标清单" sub="以下指标为公开数据代理，不是官方真实值" />
          <div className="space-y-2 p-4 text-[11px]">
            {Object.entries(latest?.factors ?? {}).flatMap(([fname, f]) =>
              Object.entries(f.proxy_notes ?? {}).map(([code, note]) => (
                <div key={`${fname}-${code}`} className="rounded border border-line bg-base/30 px-3 py-2">
                  <span className="mr-2 font-mono text-[10px] text-amber-400">{code}</span><span className="text-muted">{note}</span>
                </div>
              ))
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="完整性声明" sub="模型版本与数据完整性规则" />
          <div className="space-y-3 p-4 text-[11px] leading-relaxed text-muted">
            <p>· 所有子指标转为 0-100，优先使用 3 年滚动历史百分位，仅使用 t 时刻及之前数据。</p>
            <p>· 数据不足时显示 WARMING UP / DATA INSUFFICIENT，缺失因子不填零，按有效权重重新归一化并展示覆盖率。</p>
            <p>· FWI 正式发布需至少 4 个因子有效、权重覆盖率 ≥80%、BTC 核心行情有效、时间戳一致。</p>
            <p>· 若所有数据源失败，保留上一次有效数据，不生成假分数。</p>
            <p>· 模型版本：<span className="font-mono text-slate-300">{status?.model_version ?? '—'}</span> · 页面显示实际数据时间，不将定时触发时间冒充数据时间。</p>
            <p>· 跨交易所数据标注来源，不静默混合。</p>
          </div>
        </Card>
      </div>
      <div className="text-center font-mono text-[10px] text-muted">全局总市值 {fmtMoney(market?.global?.market_cap_usd)} · 24H 量 {fmtMoney(market?.global?.volume_24h_usd)}</div>
    </div>
  )
}
