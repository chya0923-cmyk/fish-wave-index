export function fmtMoney(v?: number | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e12) return `$${(v / 1e12).toFixed(2)}T`
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`
  return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

export function fmtNum(v?: number | null, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function deltaTone(v: number): string {
  if (v > 0) return 'text-up'
  if (v < 0) return 'text-risk'
  return 'text-muted'
}
