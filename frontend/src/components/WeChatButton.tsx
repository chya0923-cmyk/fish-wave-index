import { useEffect, useRef, useState } from 'react'

const WECHAT_ID = 'DaYiJin'

function WeChatGlyph() {
  return (
    <svg viewBox="0 0 28 28" className="h-[17px] w-[17px]" aria-hidden="true" fill="currentColor">
      <path d="M11.2 3.2C6.1 3.2 2 6.6 2 10.9c0 2.4 1.3 4.6 3.4 6l-.8 2.6 3-1.5c1.1.4 2.3.6 3.6.6h.6a6.6 6.6 0 0 1-.3-2c0-4.3 4-7.7 9-7.7h.6c-1.2-3.1-4.8-5.7-8.9-5.7Z" />
      <path d="M26 16.2c0-3.4-3.3-6.2-7.4-6.2s-7.4 2.8-7.4 6.2 3.3 6.2 7.4 6.2c.9 0 1.8-.1 2.6-.4l2.4 1.2-.7-2.1c1.8-1.1 3.1-2.9 3.1-4.9Z" />
    </svg>
  )
}

export default function WeChatButton() {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(WECHAT_ID)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard unavailable */ }
  }

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="微信联系 DaYiJin"
        aria-expanded={open}
        title="微信：DaYiJin"
        className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 transition-colors ${
          open ? 'border-up/50 bg-up/10 text-up' : 'border-line/80 bg-panel/60 text-up/90 hover:border-up/50 hover:text-up'
        }`}
      >
        <WeChatGlyph />
        <span className="text-[11px] font-medium tracking-wide">微信</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[228px] rounded-2xl border border-line/80 bg-panel p-4 shadow-soft animate-fade">
          <div className="eyebrow">WECHAT · 微信</div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="num text-[15px] font-semibold text-slate-100">{WECHAT_ID}</span>
            <button
              type="button"
              onClick={copy}
              className={`rounded-full border px-2.5 py-1 text-[10.5px] transition-colors ${
                copied ? 'border-up/50 text-up' : 'border-line text-muted hover:border-up/50 hover:text-up'
              }`}
            >
              {copied ? '已复制' : '复制'}
            </button>
          </div>
          <div className="mt-2.5 text-[11px] leading-relaxed text-dim">合作交流 · 添加时请备注来意</div>
          <div className="mt-2.5 h-px bg-line/70" />
          <div className="mt-2 text-[10px] leading-relaxed text-dim">微信号即上方 ID，点击复制后可在微信内搜索添加。</div>
        </div>
      )}
    </div>
  )
}
