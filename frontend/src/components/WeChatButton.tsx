import { useState } from 'react'

const WECHAT_ID = 'DaYiJin'

function WeChatGlyph() {
  return (
    <svg viewBox="0 0 28 28" className="h-4 w-4" aria-hidden="true" fill="currentColor">
      <path d="M11.2 3.2C6.1 3.2 2 6.6 2 10.9c0 2.4 1.3 4.6 3.4 6l-.8 2.6 3-1.5c1.1.4 2.3.6 3.6.6h.6a6.6 6.6 0 0 1-.3-2c0-4.3 4-7.7 9-7.7h.6c-1.2-3.1-4.8-5.7-8.9-5.7Z" />
      <path d="M26 16.2c0-3.4-3.3-6.2-7.4-6.2s-7.4 2.8-7.4 6.2 3.3 6.2 7.4 6.2c.9 0 1.8-.1 2.6-.4l2.4 1.2-.7-2.1c1.8-1.1 3.1-2.9 3.1-4.9Z" />
    </svg>
  )
}

export default function WeChatButton() {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(WECHAT_ID)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard unavailable */ }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-label="微信号 DaYiJin"
        title="微信号 DaYiJin"
        className="flex h-8 items-center gap-1.5 rounded border border-line bg-panel/60 px-2 text-up transition-colors hover:border-up/60"
      >
        <WeChatGlyph />
        <span className="hidden font-mono text-[10px] tracking-wide sm:inline">DaYiJin</span>
      </button>
      {open && (
        <div
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          className="absolute right-0 top-full z-50 mt-2 w-48 rounded border border-line bg-panel p-3 shadow-xl"
        >
          <div className="font-mono text-[9px] uppercase tracking-widest text-muted">WECHAT · 微信</div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-sm font-semibold text-slate-100">{WECHAT_ID}</span>
            <button type="button" onClick={copy}
              className="rounded border border-line px-2 py-1 font-mono text-[10px] text-muted transition-colors hover:border-up/60 hover:text-up">
              {copied ? '已复制' : '复制'}
            </button>
          </div>
          <div className="mt-2 text-[11px] text-muted">合作交流 · 添加时请备注来意</div>
        </div>
      )}
    </div>
  )
}
