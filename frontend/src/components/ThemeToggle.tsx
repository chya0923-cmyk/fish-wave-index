import type { Theme } from '../hooks/useTheme'

export default function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
      title={dark ? '切换到浅色模式' : '切换到深色模式'}
      className="relative flex h-8 w-[68px] items-center rounded-full border border-line bg-panel/60 px-1 transition-colors hover:border-up/50"
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform duration-200 ${
          dark ? 'translate-x-0 bg-up/20 text-up' : 'translate-x-[34px] bg-up/20 text-up'
        }`}
      >
        {dark ? (
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M17.4 12.6A7.5 7.5 0 0 1 7.4 2.6 7.5 7.5 0 1 0 17.4 12.6Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="10" cy="10" r="3.4" />
            <path d="M10 1.6v2M10 16.4v2M1.6 10h2M16.4 10h2M4.1 4.1l1.4 1.4M14.5 14.5l1.4 1.4M15.9 4.1l-1.4 1.4M5.5 14.5l-1.4 1.4" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="pointer-events-none absolute right-2 font-mono text-[8px] tracking-widest text-muted">
        {dark ? 'DARK' : 'LIGHT'}
      </span>
    </button>
  )
}
