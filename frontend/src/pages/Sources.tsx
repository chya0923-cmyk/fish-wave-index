import type { ReactNode } from 'react'
import { useDataStatus, useMarket, useLatest } from '../hooks/useData'
import { Card, Stat, StatePill, Bar } from '../components/Card'
import PageHeader from '../components/PageHeader'
import { fmtMoney } from '../utils/format'
import type { FactorKey } from '../types'

const SOURCE_DOCS = [
  { name: 'Binance', url: 'https://developers.binance.com/docs/binance-spot-api-docs', role: '现货 K 线 / taker 买卖代理 / 永续资金费率 / OI / 合约量', proxy: '部分（CVD 代理）', limit: 'OI 免费历史约 30 天（1h 聚合）；部分 CI 区域返回 451' },
  { name: 'Bybit', url: 'https://bybit-exchange.github.io/docs/v5/market', role: 'BTC 行情交叉验证', proxy: '否', limit: '仅辅助验证，不与主指标混合；部分 CI 区域返回 403' },
  { name: 'OKX', url: 'https://www.okx.com/docs-v5/en/', role: 'BTC/ETH 行情 / 资金费率交叉验证 / 地域封锁回退', proxy: '否', limit: '回退时单独标注来源，不静默混入 Binance 数据集' },
  { name: 'CoinPaprika', url: 'https://docs.coinpaprika.com/', role: '总市值 / 成交量 / BTC 占比 / TOP20 名单 / 30 日表现', proxy: '是（TOP20 代理）', limit: '免费历史最多约 90 天；当前成分回溯有幸存者偏差' },
  { name: 'Alternative.me', url: 'https://api.alternative.me/fng/', role: '恐惧贪婪指数及历史', proxy: '否', limit: '每日更新，有速率限制' },
]
const fmtTs = (v?: string | null) => (v ? v.replace('T', ' ').replace('Z', '').slice(0, 16) : '—')
const FACTOR_CN: Record<FactorKey, string> = { trend: '趋势结构', breadth: '市场广度', spot_flow: '现货资金', leverage: '杠杆风险', valuation: '情绪估值' }

export default function Sources() {
  const { data: status } = useDataStatus()
  const { data: market } = useMarket()
  const { data: latest } = useLatest()
  const q = status?.quality
  const dc = q?.data_coverage

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="数据来源" en="DATA SOURCES" sub="全部免费公开接口 · 无 API Key · 可追溯抓取与校验" />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="eyebrow">MODEL STATUS</span><StatePill status={q?.model_status ?? 'LOADING'} /></div>
          <div className="mt-2 text-[11px] leading-relaxed text-muted">{q?.model_status_reason ?? '—'}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="eyebrow">DATA COVERAGE</span><span className="num text-[14px] text-slate-100">{dc ? `${(dc.ratio * 100).toFixed(0)}% · ${dc.level}` : '—'}</span></div>
          <div className="mt-2"><Bar value={dc?.ratio ?? null} /></div>
          <div className="mt-1.5 text-[10px] leading-relaxed text-dim">{dc?.definition ?? '—'}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="eyebrow">HISTORY STATUS</span><StatePill status={q?.history_status?.status ?? 'LOADING'} /></div>
          <div className="mt-2 text-[11px] leading-relaxed text-muted">{q?.history_status?.note ?? '—'}</div>
          <div className="mt-1 num text-[10px] text-dim">{status?.history_start} → {status?.history_end}</div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="计算状态" value={status?.computation_status ?? '—'} sub={status?.fwi_status ?? ''} />
        <Stat label="有效因子" value={`${status?.valid_factor_count ?? 0}/5`} sub={status?.valid_factors?.join(', ') ?? ''} />
        <Stat label="原始指标数" value={status?.raw_indicator_count ?? '—'} sub="含全部子指标" />
        <Stat label="质量自检" value={`${q?.checks_passed ?? 0}/${q?.checks_total ?? 0}`} sub="通过 / 总数" />
      </div>

      {dc && (
        <Section title="各因子数据覆盖率" sub="按因子权重加权，而非仅统计有效因子个数" open>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
            {Object.entries(dc.per_factor).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line/60 bg-elev/25 p-3">
                <div className="text-[11.5px] text-slate-200">{FACTOR_CN[k as FactorKey]}</div>
                <div className="num mt-1 text-[20px] text-slate-100">{(v.coverage * 100).toFixed(0)}%</div>
                <div className="mt-2"><Bar value={v.coverage} color={v.coverage >= .7 ? '#16C7A0' : '#EF6268'} /></div>
                <div className="mt-2 text-[9.5px] text-dim">权重 {(v.weight * 100).toFixed(0)}% · 分数 {v.score ?? '—'}</div>
                <div className="text-[9.5px] text-dim">缺失：{v.missing_sub_indicators.length ? v.missing_sub_indicators.join('、') : '无'}</div>
              </div>
            ))}
          </div>
          {dc.non_complete_model && <div className="mt-3 text-[10px] text-amber/90">
            非完整模型：有效权重已重新归一化 → {Object.entries(dc.effective_normalised_weights ?? {}).map(([k, w]) => `${FACTOR_CN[k as FactorKey]} ${(w * 100).toFixed(1)}%`).join(' · ')}
          </div>}
        </Section>
      )}

      {q && (
        <Section title="数据质量自检" sub="每次更新自动执行，失败保留上次有效数据">
          <div className="divide-y divide-line/50">
            {q.checks.map((c) => (
              <div key={c.name} className="flex flex-wrap items-center gap-3 py-2.5 text-[11px]">
                <span className={`num w-12 shrink-0 text-[9.5px] ${c.status === 'PASS' ? 'text-up' : c.status === 'WARN' ? 'text-amber' : 'text-risk'}`}>{c.status}</span>
                <span className="num w-40 shrink-0 text-[10px] text-slate-300">{c.name}</span>
                <span className="flex-1 text-[10px] leading-relaxed text-dim">{c.detail}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="接口运行状态" sub={`数据时间 ${fmtTs(status?.as_of)} · 生成于 ${fmtTs(status?.generated_at)}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-[11.5px]">
            <thead className="border-b border-line/70 text-[9.5px] uppercase tracking-wider text-dim">
              <tr><th className="px-3 py-2">数据源</th><th className="px-3 py-2">状态</th><th className="px-3 py-2 text-right">最近成功</th><th className="px-3 py-2 text-right">请求数</th><th className="px-3 py-2">说明</th></tr>
            </thead>
            <tbody>
              {(status?.sources ?? []).map((s) => (
                <tr key={s.source} className="border-b border-line/40">
                  <td className="px-3 py-2 font-medium text-slate-200">{s.source}</td>
                  <td className="px-3 py-2"><span className={`num text-[9.5px] ${s.status === 'ok' ? 'text-up' : s.status === 'unavailable' ? 'text-dim' : 'text-risk'}`}>{s.status.toUpperCase()}</span></td>
                  <td className="px-3 py-2 text-right num text-[9.5px] text-dim">{fmtTs(s.last_success)}</td>
                  <td className="px-3 py-2 text-right num text-dim">{s.request_count}</td>
                  <td className="px-3 py-2 text-[9.5px] text-dim">{s.notes || s.last_error || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="数据字典与口径" sub="所有指标均可追溯至原始接口">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[11.5px]">
            <thead className="border-b border-line/70 text-[9.5px] uppercase tracking-wider text-dim"><tr><th className="px-3 py-2">数据源</th><th className="px-3 py-2">用途</th><th className="px-3 py-2 text-center">API Key</th><th className="px-3 py-2 text-center">代理</th><th className="px-3 py-2">历史覆盖 / 限制</th></tr></thead>
            <tbody>
              {SOURCE_DOCS.map((s) => (
                <tr key={s.name} className="border-b border-line/40">
                  <td className="px-3 py-2"><a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-blue hover:underline">{s.name} ↗</a></td>
                  <td className="px-3 py-2 text-muted">{s.role}</td>
                  <td className="px-3 py-2 text-center num text-up">NO</td>
                  <td className={`px-3 py-2 text-center text-[9.5px] ${s.proxy === '否' ? 'text-up' : 'text-amber'}`}>{s.proxy}</td>
                  <td className="px-3 py-2 text-[9.5px] text-amber/80">{s.limit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="代理指标清单" sub="公开数据代理，不是官方真实值">
        <div className="space-y-1.5 text-[10.5px]">
          {Object.entries(latest?.factors ?? {}).flatMap(([fname, f]) =>
            Object.entries(f.proxy_notes ?? {}).map(([code, note]) => (
              <div key={`${fname}-${code}`} className="flex gap-2 rounded-lg border border-line/50 bg-elev/20 px-3 py-2">
                <span className="num shrink-0 text-[9.5px] text-amber">{code}</span><span className="text-muted">{note}</span>
              </div>
            ))
          )}
          <div className="flex gap-2 rounded-lg border border-line/50 bg-elev/20 px-3 py-2"><span className="num shrink-0 text-[9.5px] text-amber">FRI-Q</span><span className="text-muted">流动性压力为 BTC 现货成交量变化代理，不是订单簿深度。</span></div>
        </div>
      </Section>

      <Section title="完整性声明" sub="模型版本与数据完整性规则">
        <div className="space-y-1.5 text-[10.5px] leading-relaxed text-muted">
          <p>· 子指标使用 3 年滚动历史百分位（仅 t 时刻及之前数据，已通过未来数据泄漏自检）。</p>
          <p>· 数据不足按三态显示；缺失因子不填零。</p>
          <p>· 正式发布需至少 4 个因子有效、有效权重覆盖率 ≥80%、BTC 核心行情有效、时间戳一致。</p>
          <p>· 数据源全部失败时保留上一次有效数据，不生成假分数。</p>
          <p>· 历史读数合并保护 + 年度分片，不覆盖原有有效记录；周线/月线由日线聚合。</p>
          <p>· 模型 <span className="num text-slate-300">{status?.model_version ?? '—'}</span> · 公式 <span className="num text-slate-300">{status?.formula_version ?? 'FWI-1.0.0'}</span>。</p>
        </div>
      </Section>

      <div className="text-center text-[9.5px] text-dim">全局总市值 {fmtMoney(market?.global?.market_cap_usd)} · 24H 量 {fmtMoney(market?.global?.volume_24h_usd)}</div>
    </div>
  )
}

function Section({ title, sub, open, children }: { title: string; sub?: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="surface group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-[12.5px] font-medium text-slate-100">{title}</h2>
          {sub && <p className="mt-0.5 text-[10.5px] text-muted">{sub}</p>}
        </div>
        <span className="text-[11px] text-dim transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-line/70 px-4 py-4 sm:px-5">{children}</div>
    </details>
  )
}
