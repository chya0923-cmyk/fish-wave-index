export type FactorKey = 'trend' | 'breadth' | 'spot_flow' | 'leverage' | 'valuation'

export interface SubIndicator {
  raw_latest: number | null
  score_latest: number | null
  weight: number
}

export interface Factor {
  name: string
  score: number | null
  change_7d: number | null
  contribution: number | null
  weight: number
  coverage: number | null
  sub_indicators: Record<string, SubIndicator>
  sources: string[]
  proxy_notes: Record<string, string>
  status: string
}

export interface Stage { code: string; cn: string; en: string; range?: number[] }
export interface Direction { code: string; cn: string; en: string; change_28d?: number }

export interface Ticker {
  price?: number
  change_24h_pct?: number
  high_24h?: number
  low_24h?: number
  volume_24h_quote?: number
  source?: string
}
export interface GlobalMarket {
  market_cap_usd?: number
  volume_24h_usd?: number
  btc_dominance?: number
  market_cap_change_24h?: number
  last_updated?: number
  source?: string
}

export interface Latest {
  model_version: string
  as_of: string
  generated_at: string
  fwi: {
    value: number | null
    status: string
    change_24h: number | null
    change_7d: number | null
    stage: Stage
    direction: Direction
    coverage_ratio: number | null
    valid_factors: string[]
    warning: string
  }
  cm: { value: number | null; status: string }
  fri: { value: number | null; status: string; weights: Record<string, number> }
  factors: Record<FactorKey, Factor>
  market: { btc: Ticker; eth: Ticker; global: GlobalMarket }
}

export interface HistoryRow {
  date: string
  timestamp: string
  fwi: number
  cm: number | null
  fri: number | null
  stage: string
  btc_price: number | null
  fwd_7d_pct?: number | null
  fwd_30d_pct?: number | null
  fwd_90d_pct?: number | null
  trend?: number | null
  breadth?: number | null
  spot_flow?: number | null
  leverage?: number | null
  valuation?: number | null
}

export interface History {
  model_version: string
  count: number
  as_of: string
  note: string
  rows: HistoryRow[]
}

export interface SourceStatus {
  source: string
  status: string
  last_success: string | null
  last_error: string | null
  request_count: number
  notes: string
}
export interface DataStatus {
  model_version: string
  as_of: string
  generated_at: string
  computation_status: string
  fwi_status: string
  valid_factors: string[]
  valid_factor_count: number
  coverage_ratio: number | null
  raw_indicator_count: number
  sources: SourceStatus[]
  history_start: string | null
  history_end: string | null
}

export interface Asset {
  symbol: string
  name: string | null
  rank: number | null
  price: number | null
  market_cap: number | null
  volume_24h: number | null
  change_30d: number | null
  above_ema50: boolean | null
  above_sma200: boolean | null
  history_bars: number
}
export interface Assets { as_of: string; universe: string; survivorship_bias: boolean; assets: Asset[] }

export interface Market {
  collected_at: string
  btc: Ticker
  eth: Ticker
  global: GlobalMarket
  cross_check: { source: string; last_price?: number | null; funding_rate?: number | null; kline_bars?: number; available: boolean }[]
}

export interface Backtest {
  status: string
  sample_size: number
  disclaimer: string
  split: Record<string, { start: string; end: string; rows: number; fwi_30d: Record<string, unknown> }>
  horizons: Record<string, Record<string, Record<string, unknown>>>
  by_stage: Record<string, Record<string, Record<string, unknown>>>
  mfe_mae_30d: { avg_mfe_pct: number | null; avg_mae_pct: number | null; samples: number }
}
