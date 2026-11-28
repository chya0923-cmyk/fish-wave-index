import { NavLink, Outlet } from 'react-router-dom'
import Logo from './Logo'
import { useLatest } from '../hooks/useData'

const NAV = [
  { to: '/', label: '总览', en: 'DASHBOARD' },
  { to: '/breadth', label: '市场广度', en: 'BREADTH' },
  { to: '/flow', label: '资金结构', en: 'FLOW' },
  { to: '/replay', label: '周期回放', en: 'REPLAY' },
  { to: '/sources', label: '数据来源', en: 'SOURCES' },
]

export default function Layout() {
  const { data } = useLatest()
  const asOf = data?.as_of ? new Date(data.as_of).toLocaleString('zh-CN', { hour12: false }) : '—'
  const status = data?.fwi?.status ?? 'LOADING'

  return (
    <div className="min-h-screen bg-base text-slate-200">
      <header className="sticky top-0 z-30 border-b border-line bg-base/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <NavLink to="/"><Logo /></NavLink>
          <div className="flex items-center gap-4 font-mono text-[11px] text-muted">
            <span className="hidden sm:inline">DATA AS OF <span className="text-slate-300">{asOf}</span></span>
            <span className={`rounded border px-2 py-1 ${status === 'OK' ? 'border-up/40 text-up' : 'border-amber-500/40 text-amber-400'}`}>{status}</span>
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-3 lg:px-5">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `whitespace-nowrap border-b-2 px-3 py-2.5 text-xs transition-colors ${
                isActive ? 'border-up text-up' : 'border-transparent text-muted hover:text-slate-200'}`}>
              {n.label} <span className="ml-1 font-mono text-[9px] opacity-60">{n.en}</span>
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-6 lg:px-6"><Outlet /></main>
      <footer className="mt-10 border-t border-line px-4 py-6 text-center text-[11px] text-muted">
        <div className="font-mono tracking-widest text-slate-400">READ THE CYCLE. NOT JUST THE PRICE.</div>
        <div className="mt-2">不预测价格，只识别周期 · FWI {data?.model_version ?? ''} · 数据来自免费公开接口</div>
        <div className="mt-1">本网站仅供研究参考，不构成投资建议。</div>
      </footer>
    </div>
  )
}
