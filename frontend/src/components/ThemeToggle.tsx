import type { Theme } from '../hooks/useTheme'

export default function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
      title={dark ? '切换到浅色模式' : '切换到深色模式'}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-line/80 bg-panel/60 text-muted transition-colors hover:border-up/50 hover:text-up active:scale-95"
    >
      {dark ? (
        <svg viewBox="0 0 20 20" className="h-[17px] w-[17px]" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="10" cy="10" r="3.5" />
          <path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M15.8 4.2l-1.4 1.4M5.6 14.4l-1.4 1.4" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 20 20" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true">
          <path d="M17.4 12.6A7.5 7.5 0 0 1 7.4 2.6 7.5 7.5 0 1 0 17.4 12.6Z" />
        </svg>
      )}
    </button>
  )
}
