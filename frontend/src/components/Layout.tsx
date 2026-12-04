import { NavLink, Outlet } from 'react-router-dom'
import Logo from './Logo'
import WeChatButton from './WeChatButton'
import ThemeToggle from './ThemeToggle'
import { useTheme } from '../hooks/useTheme'
import { useLatest } from '../hooks/useData'

const NAV = [
  { to: '/', label: '首页', short: '首页', en: 'DASHBOARD' },
  { to: '/cycle', label: '周期分析', short: '周期', en: 'CYCLE' },
  { to: '/breadth', label: '市场广度', short: '广度', en: 'BREADTH' },
  { to: '/flow', label: '资金结构', short: '资金', en: 'FLOW' },
  { to: '/replay', label: '历史回放', short: '回放', en: 'REPLAY' },
  { to: '/methodology', label: '模型说明', short: '说明', en: 'MODEL' },
  { to: '/sources', label: '数据来源', short: '来源', en: 'SOURCES' },
]

export function statusTone(status?: string) {
  if (!status) return 'border-line text-muted'
  if (status === 'NORMAL' || status === 'OK') return 'border-up/40 text-up bg-up/10'
  if (status.includes('WARMING') || status === 'PARTIAL' || status === 'PRELIMINARY') return 'border-amber/40 text-amber bg-amber/10'
  return 'border-risk/40 text-risk bg-risk/10'
}

export default function Layout() {
  const { data } = useLatest()
  const { theme, toggle } = useTheme()

  return (
    <div className="flex min-h-screen flex-col bg-base text-slate-200">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-base/80 backdrop-blur-xl">
        <div className="mx-auto max-w-content px-4 sm:px-6">
          <div className="flex h-[58px] items-center justify-between gap-3">
            <NavLink to="/" aria-label="鱼波周期指数 首页" className="shrink-0">
              <Logo />
            </NavLink>

            {/* Desktop navigation */}
            <nav className="hidden items-center gap-0.5 lg:flex">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) => `rounded-full px-3 py-1.5 text-[13px] transition-colors ${
                    isActive ? 'bg-up/10 font-medium text-up' : 'text-muted hover:bg-elev/60 hover:text-slate-200'
                  }`}
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <WeChatButton />
              <ThemeToggle theme={theme} onToggle={toggle} />
            </div>
          </div>

          {/* Mobile navigation — all seven entries fit, no horizontal squeeze */}
          <nav className="no-scrollbar -mx-1 flex items-center justify-between gap-0.5 pb-2.5 lg:hidden">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === '/'}
                className={({ isActive }) => `whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] transition-colors ${
                  isActive ? 'bg-up/10 font-medium text-up' : 'text-muted'
                }`}
              >
                <span className="sm:hidden">{n.short}</span>
                <span className="hidden sm:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-content flex-1 px-4 py-5 sm:px-6 sm:py-7">
        <Outlet />
      </main>

      <footer className="mt-8 border-t border-line/60">
        <div className="mx-auto flex max-w-content flex-col items-center gap-1.5 px-6 py-7 text-center">
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-dim">
            FISH WAVE INDEX · 鱼波周期指数
          </div>
          <div className="text-[11px] text-muted">人生发财靠康波，币圈发财靠鱼波。</div>
          <div className="mt-1 text-[10px] leading-relaxed text-dim">
            {data?.model_version ?? 'FWI-2.0.0'} · 公式 {data?.formula_version ?? 'FWI-1.0.0'} · 仅供周期研究参考，不构成投资建议
          </div>
        </div>
      </footer>
    </div>
  )
}
