import { NavLink, Outlet } from 'react-router-dom'
import Logo from './Logo'
import WeChatButton from './WeChatButton'
import ThemeToggle from './ThemeToggle'
import { useTheme } from '../hooks/useTheme'
import { useLatest } from '../hooks/useData'

const NAV = [
  { to: '/', label: '首页', en: 'DASHBOARD' },
  { to: '/cycle', label: '周期分析', en: 'CYCLE LAB' },
  { to: '/breadth', label: '市场广度', en: 'BREADTH' },
  { to: '/flow', label: '资金结构', en: 'FLOW' },
  { to: '/replay', label: '历史回放', en: 'REPLAY' },
  { to: '/methodology', label: '模型说明', en: 'METHODOLOGY' },
  { to: '/sources', label: '数据来源', en: 'SOURCES' },
]

export function statusTone(status?: string) {
  if (!status) return 'border-line text-muted'
  if (status === 'NORMAL' || status === 'OK') return 'border-up/50 text-up bg-up/10'
  if (status.includes('WARMING') || status === 'PARTIAL' || status === 'PRELIMINARY') return 'border-amber-500/50 text-amber-400 bg-amber-500/10'
  return 'border-risk/50 text-risk bg-risk/10'
}

export default function Layout() {
  const { data } = useLatest()
  const { theme, toggle } = useTheme()
  const asOf = data?.as_of ? new Date(data.as_of).toLocaleString('zh-CN', { hour12: false }) : '—'
  const modelStatus = data?.status?.model_status ?? 'LOADING'
  const coverage = data?.status?.data_coverage?.ratio

  return (
    <div className="min-h-screen bg-base text-slate-200">
      <header className="sticky top-0 z-30 border-b border-line bg-base/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <NavLink to="/"><Logo /></NavLink>
          <div className="hidden text-right text-[11px] leading-tight text-muted md:block">
            <div className="font-mono tracking-[0.18em] text-slate-300">人生发财靠康波，币圈发财靠鱼波。</div>
            <div className="mt-0.5 font-mono text-[9px] tracking-widest opacity-70">READ THE CYCLE. NOT JUST THE PRICE.</div>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted">
            <span className="hidden md:inline">AS OF <span className="text-slate-300">{asOf}</span></span>
            {coverage !== undefined && <span className="hidden rounded border border-line px-2 py-1 lg:inline">COV {(coverage * 100).toFixed(0)}%</span>}
            <span className={`hidden rounded border px-2 py-1 tracking-wider sm:inline ${statusTone(modelStatus)}`}>{modelStatus}</span>
            <WeChatButton />
            <ThemeToggle theme={theme} onToggle={toggle} />
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1500px] gap-0.5 overflow-x-auto px-2 sm:px-4 lg:px-5">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) => `whitespace-nowrap border-b-2 px-2.5 py-2.5 text-xs transition-colors sm:px-3 ${
                isActive ? 'border-up text-up' : 'border-transparent text-muted hover:text-slate-200'}`}>
              {n.label} <span className="ml-0.5 hidden font-mono text-[9px] opacity-55 lg:inline">{n.en}</span>
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1500px] px-3 py-5 sm:px-4 lg:px-6"><Outlet /></main>
      <footer className="mt-10 border-t border-line px-4 py-7 text-center text-[11px] text-muted">
        <div className="font-mono tracking-widest text-slate-400">FISH WAVE INDEX · 鱼波周期指数 · FWI</div>
        <div className="mt-2 text-slate-300">人生发财靠康波，币圈发财靠鱼波。</div>
        <div className="mt-2 font-mono text-[10px]">
          {data?.model_version ?? 'FWI-2.0.0'} · 公式 {data?.formula_version ?? 'FWI-1.0.0'} · 数据来自免费公开接口
        </div>
        <div className="mt-1">本网站仅供周期研究参考，不预测价格，不构成投资建议。</div>
      </footer>
    </div>
  )
}
