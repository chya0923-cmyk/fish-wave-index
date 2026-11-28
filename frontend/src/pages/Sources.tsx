import { useDataStatus, useMarket, useLatest } from '../hooks/useData'
import { Card, CardHeader, Stat, StatePill, Bar } from '../components/Card'
import { fmtMoney } from '../utils/format'
import type { FactorKey } from '../types'

const SOURCE_DOCS = [
  { name: 'Binance', url: 'https://developers.binance.com/docs/binance-spot-api-docs', role: '现货 K 线 / taker 买卖代理 / 永续资金费率 / OI / 合约量', proxy: '部分（CVD 代理）', limit: 'OI 免费历史约 30 天（1h 聚合）；部分 CI 区域返回 451' },
  { name: 'Bybit', url: 'https://bybit-exchange.github.io/docs/v5/market', role: 'BTC 行情交叉验证', proxy: '否', limit: '仅辅助验证，不与主指标混合；部分 CI 区域返回 403' },
  { name: 'OKX', url: 'https://www.okx.com/docs-v5/en/', role: 'BTC/ETH 行情 / 资金费率交叉验证 / 地域封锁回退', proxy: '否', limit: '回退时单独标注来源，不静默混入 Binance 数据集' },
  { name: 'CoinPaprika', url: 'https://docs.coinpaprika.com/', role: '总市值 / 成交量 / BTC 占比 / TOP20 名单 / 30 日表现', proxy: '是（TOP20 代理）', limit: '免费历史最多约 90 天；当前成分回溯有幸存者偏差' },
  { name: 'Alternative.me', url: 'https://api.alternative.me/fng/', role: '恐惧贪婪指数及历史', proxy: '否', limit: '每日更新，有速率限制' },
]
const FACTOR_CN: Record<FactorKey, string> = { trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' }

export default function Sources() {
  const { data: status } = useDataStatus()
  const { data: market } = useMarket()
  const { data: latest } = useLatest()
  const q = status?.quality
  const dc = q?.data_coverage

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">数据来源 <span className="font-mono text-sm text-muted">/ DATA SOURCES</span></h1>
        <p className="mt-1 text-xs text-muted">全部使用免费公开接口 · 无 API Key · 无付费数据 · 记录抓取时间、数据时间与数据质量</p>
      </div>

      {/* Three independent status dimensions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-widest text-muted">MODEL STATUS</span><StatePill status={q?.model_status ?? 'LOADING'} /></div>
          <div className="mt-2 text-[11px] leading-relaxed text-muted">{q?.model_status_reason ?? '—'}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-widest text-muted">DATA COVERAGE</span><span className="font-mono text-sm text-slate-100">{dc ? `${(dc.ratio * 100).toFixed(0)}% · ${dc.level}` : '—'}</span></div>
          <div className="mt-2"><Bar value={dc?.ratio ?? null} color="#16A085" /></div>
          <div className="mt-1 text-[10px] leading-relaxed text-muted">{dc?.definition ?? '—'}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-widest text-muted">HISTORY STATUS</span><StatePill status={q?.history_status?.status ?? 'LOADING'} /></div>
          <div className="mt-2 text-[11px] leading-relaxed text-muted">{q?.history_status?.note ?? '—'}</div>
          <div className="mt-1 font-mono text-[10px] text-muted">{status?.history_start} → {status?.history_end}</div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="计算状态" value={status?.computation_status ?? '—'} sub={status?.fwi_status ?? ''} />
        <Stat label="有效因子" value={`${status?.valid_factor_count ?? 0}/5`} sub={status?.valid_factors?.join(', ') ?? ''} />
        <Stat label="原始指标数" value={status?.raw_indicator_count ?? '—'} sub="含全部子指标" />
        <Stat label="质量自检" value={`${q?.checks_passed ?? 0}/${q?.checks_total ?? 0}`} sub="通过 / 总数" />
      </div>

      {/* Per-factor coverage */}
      {dc && (
        <Card>
          <CardHeader title="各因子数据覆盖率" sub="P0 修复：总覆盖率按因子权重加权，而非仅统计有效因子个数" />
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-5">
            {Object.entries(dc.per_factor).map(([k, v]) => (
              <div key={k} className="rounded border border-line bg-base/30 p-3">
                <div className="text-xs text-slate-200">{FACTOR_CN[k as FactorKey]}</div>
                <div className="mt-1 font-mono text-2xl text-slate-100">{(v.coverage * 100).toFixed(0)}%</div>
                <div className="mt-2"><Bar value={v.coverage} color={v.coverage >= .7 ? '#16A085' : '#E05A5A'} /></div>
                <div className="mt-2 text-[10px] text-muted">权重 {(v.weight * 100).toFixed(0)}% · 分数 {v.score ?? '—'}</div>
                <div className="text-[10px] text-muted">缺失子指标：{v.missing_sub_indicators.length ? v.missing_sub_indicators.join('、') : '无'}</div>
              </div>
            ))}
          </div>
          {dc.non_complete_model && <div className="border-t border-line px-4 py-3 text-[10px] text-amber-400">
            非完整模型读数：有效因子权重已重新归一化 → {Object.entries(dc.effective_normalised_weights ?? {}).map(([k, w]) => `${FACTOR_CN[k as FactorKey]} ${(w * 100).toFixed(1)}%`).join(' · ')}
          </div>}
        </Card>
      )}

      {/* Quality self-checks */}
      {q && (
        <Card>
          <CardHeader title="数据质量自检" sub="每次更新自动执行，失败会触发校验错误并保留上次有效数据" />
          <div className="divide-y divide-line/60">
            {q.checks.map((c) => (
              <div key={c.name} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-xs">
                <span className={`w-16 shrink-0 font-mono text-[10px] ${c.status === 'PASS' ? 'text-up' : c.status === 'WARN' ? 'text-amber-400' : 'text-risk'}`}>{c.status}</span>
                <span className="w-44 shrink-0 font-mono text-[10px] text-slate-300">{c.name}</span>
                <span className="flex-1 text-[10px] leading-relaxed text-muted">{c.detail}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Interface run status */}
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

      {/* Data dictionary */}
      <Card>
        <CardHeader title="数据字典与口径" sub="所有指标均可追溯至原始接口" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-muted"><tr><th className="px-4 py-2">数据源</th><th className="px-4 py-2">用途</th><th className="px-4 py-2 text-center">API Key</th><th className="px-4 py-2 text-center">代理指标</th><th className="px-4 py-2">历史覆盖 / 限制</th></tr></thead>
            <tbody>
              {SOURCE_DOCS.map((s) => (
                <tr key={s.name} className="border-b border-line/50">
                  <td className="px-4 py-2"><a href={s.url} target="_blank" rel="noreferrer" className="font-semibold text-neutral hover:underline">{s.name} ↗</a></td>
                  <td className="px-4 py-2 text-muted">{s.role}</td>
                  <td className="px-4 py-2 text-center font-mono text-up">NO</td>
                  <td className={`px-4 py-2 text-center font-mono text-[10px] ${s.proxy === '否' ? 'text-up' : 'text-amber-400'}`}>{s.proxy}</td>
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
            <div className="rounded border border-line bg-base/30 px-3 py-2"><span className="mr-2 font-mono text-[10px] text-amber-400">FRI-Q</span><span className="text-muted">流动性压力为 BTC 现货成交量变化代理，不是订单簿深度。</span></div>
          </div>
        </Card>
        <Card>
          <CardHeader title="完整性声明" sub="模型版本与数据完整性规则" />
          <div className="space-y-3 p-4 text-[11px] leading-relaxed text-muted">
            <p>· 子指标转为 0—100，使用 3 年滚动历史百分位（仅 t 时刻及之前数据，已通过未来数据泄漏自检）。</p>
            <p>· 数据不足时按三态显示 NORMAL / WARMING UP / DATA INSUFFICIENT / API ERROR / STALE DATA；缺失因子不填零。</p>
            <p>· FWI 正式发布需至少 4 个因子有效、有效权重覆盖率 ≥80%、BTC 核心行情有效、时间戳一致。</p>
            <p>· 若数据源全部失败，保留上一次有效数据，不生成假分数；失败时自动触发 last-good 恢复。</p>
            <p>· 历史读数采用合并保护 + 年度分片，不覆盖原有有效记录；周线/月线为日线读数聚合。</p>
            <p>· 模型 <span className="font-mono text-slate-300">{status?.model_version ?? '—'}</span> · 公式 <span className="font-mono text-slate-300">{status?.formula_version ?? 'FWI-1.0.0'}</span> 未变。</p>
            <p>· 跨交易所数据标注来源，不静默混合。</p>
          </div>
        </Card>
      </div>
      <div className="text-center font-mono text-[10px] text-muted">全局总市值 {fmtMoney(market?.global?.market_cap_usd)} · 24H 量 {fmtMoney(market?.global?.volume_24h_usd)}</div>
    </div>
  )
}
