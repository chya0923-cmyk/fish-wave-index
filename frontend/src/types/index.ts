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

// ---- 2.0 data-quality layer ----
export interface FactorCoverage {
  coverage: number
  score: number | null
  weight: number
  missing_sub_indicators: string[]
  status: string
}
export interface DataCoverage {
  ratio: number
  level: 'FULL' | 'PARTIAL' | 'LOW'
  per_factor: Record<FactorKey, FactorCoverage>
  definition: string
  non_complete_model: boolean
  effective_normalised_weights: Record<string, number> | null
}
export interface HistoryStatus {
  status: string
  history_days: number
  required_days: number
  coverage_start: string | null
  coverage_end: string | null
  note: string
}
export interface StatusBlock {
  model_status: string
  model_status_reason: string
  data_coverage: DataCoverage
  history_status: HistoryStatus
  checks_passed: number
  checks_total: number
  stale_data_days: number | null
  errored_sources: string[]
}
export interface QualityCheck {
  name: string
  status: string
  detail: string
  [k: string]: unknown
}
export interface Quality extends StatusBlock {
  checks: QualityCheck[]
  core_quote_available: boolean
  generated_at: string
  status_vocabulary: string[]
  formula_version: string
  note: string
}

export interface Latest {
  model_version: string
  formula_version: string
  as_of: string
  generated_at: string
  brand?: { slogan_cn: string; slogan_en: string }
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
  fri: { value: number | null; status: string; weights: Record<string, number>; notes?: Record<string, string> }
  factors: Record<FactorKey, Factor>
  market: { btc: Ticker; eth: Ticker; global: GlobalMarket }
  status: StatusBlock
}

export interface HistoryRow {
  date: string
  timestamp: string
  fwi: number
  cm: number | null
  fri: number | null
  stage: string
  btc_price: number | null
  formula_version?: string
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
  formula_version?: string
  current_platform_version?: string
  count: number
  as_of: string
  history_preserved?: boolean
  note: string
  rows: HistoryRow[]
}

export interface AggregateRow {
  period: string
  start: string
  end: string
  bars: number
  fwi_open: number
  fwi_close: number
  fwi_avg: number | null
  cm_avg: number | null
  fri_avg: number | null
  btc_close: number | null
  stage: string | null
  factors: Record<FactorKey, number | null>
  formula_version?: string
}
export interface Aggregates {
  model_version: string
  formula_version?: string
  period: string
  count: number
  note: string
  rows: AggregateRow[]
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
  formula_version?: string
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
  quality?: Quality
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

export interface PerfStats {
  count?: number
  mean_return_pct?: number | null
  median_return_pct?: number | null
  win_rate_pct?: number | null
  std_pct?: number | null
  sharpe_per_window?: number | null
  max_drawdown_pct?: number | null
  worst_window_return_pct?: number | null
  best_window_return_pct?: number | null
  note?: string
  [k: string]: unknown
}
export interface Backtest {
  status: string
  sample_size: number
  disclaimer: string
  model_version?: string
  backtest_version?: string
  split: Record<string, { start: string; end: string; rows: number; fwi_30d: Record<string, unknown> }>
  horizons: Record<string, Record<string, Record<string, unknown>>>
  by_stage: Record<string, Record<string, Record<string, unknown>>>
  mfe_mae_30d: { avg_mfe_pct: number | null; avg_mae_pct: number | null; samples: number }
  by_fwi_bucket?: Record<string, Record<string, PerfStats>>
  by_fri_bucket?: Record<string, Record<string, PerfStats>>
  cm_turn?: Record<string, Record<string, PerfStats> | string>
  walk_forward?: { method: string; folds: { fold: number; train: string; test: string; fwi_strategy_30d: PerfStats; btc_buy_hold_30d: PerfStats }[] }
  oos?: { start: string | null; end: string | null; rows: number; fwi_strategy_30d: PerfStats; btc_buy_hold_30d: PerfStats }
  sample_overlap?: { overlapping_windows: boolean; total_rows: number; approx_independent_30d_samples: number; note: string }
  limitations?: string[]
}

// ---- 2.0 research artifacts ----
export interface AttributionFactor {
  key: FactorKey
  name: string
  score_prev: number | null
  score_now: number | null
  eff_weight_prev: number
  eff_weight_now: number
  contribution_prev: number
  contribution_now: number
  score_effect: number
  weight_effect: number
  total: number
  available: boolean
}
export interface AttributionWindow {
  days: number
  from: string
  to: string
  fwi_prev: number
  fwi_now: number
  published_delta: number
  computed_delta: number
  residual: number
  factors: AttributionFactor[]
  waterfall: { name: string; value: number; type: 'base' | 'delta' | 'total' }[]
}
export interface Attribution {
  status: string
  model_version: string
  formula_version: string
  method: string
  windows: Record<string, AttributionWindow>
  series: (Record<FactorKey, number> & { date: string; fwi: number })[]
  headline: { strongest: { name: string; value: number } | null; weakest: { name: string; value: number } | null; residual: number | null }
  notes: string[]
}

export interface MirrorMatch {
  date: string
  similarity: number
  distance: number
  dimensions: number
  fwi: number | null
  cm: number | null
  fri: number | null
  stage: string | null
  btc_price: number | null
  fwd_7d_pct: number | null
  fwd_30d_pct: number | null
  fwd_90d_pct: number | null
  max_drawdown_90d_pct: number | null
}
export interface Mirror {
  status: string
  model_version?: string
  as_of?: string
  current_state?: { fwi: number | null; cm: number | null; fri: number | null; stage: string | null; btc_price: number | null; available_dimensions: number }
  method?: string
  feature_weights?: Record<string, number>
  guards?: Record<string, unknown>
  summary?: {
    candidate_pool: number
    selected_matches: number
    avg_fwd_30d_pct: number | null
    avg_fwd_90d_pct: number | null
    positive_30d_ratio_pct: number | null
    avg_max_drawdown_90d_pct: number | null
  }
  matches: MirrorMatch[]
  disclaimer?: string
  reason?: string
  sample_size?: number
}

export interface HeatAsset {
  symbol: string
  name: string | null
  rank: number | null
  price: number | null
  market_cap: number | null
  volume_24h: number | null
  above_ema50: boolean | null
  above_sma200: boolean | null
  history_bars: number
  change_24h_pct: number | null
  change_7d_pct: number | null
  dist_ema50_pct: number | null
  dist_sma200_pct: number | null
  temperature: number | null
  status: 'OK' | 'PARTIAL' | 'MISSING' | string
}
export interface Heatmap {
  status: string
  model_version: string
  method: string
  source: string
  summary: {
    asset_count: number
    with_reading: number
    avg_temperature: number | null
    btc_temperature: number | null
    eth_temperature: number | null
    alt_avg_temperature: number | null
    btc_minus_alt: number | null
    above_ema50_pct: number
    above_sma200_pct: number
    regime_hint: string
  }
  assets: HeatAsset[]
  limitations: string[]
}

export interface MarketEvent {
  date: string
  title: string
  category: string
  description: string
  source: string
  in_index_history: boolean
  nearest_date: string | null
  fwi: number | null
  cm: number | null
  fri: number | null
  stage: string | null
  btc_price: number | null
  factors: Record<FactorKey, number | null> | null
  fwd_7d_pct: number | null
  fwd_30d_pct: number | null
  fwd_90d_pct: number | null
  max_drawdown_90d_pct: number | null
  note: string | null
}
export interface Events {
  count: number
  index_history_start: string | null
  index_history_end: string | null
  events: MarketEvent[]
  disclaimer: string
  sources: string[]
}

export interface Report {
  date: string
  model_version: string
  formula_version: string
  generated_from: string
  full_report: string
  short_report: string
  headline: { stage: string; fwi: number | null; cm: number | null; fri: number | null }
  disclaimer: string
}

export interface ModelVersionEntry {
  version: string
  released: string
  type: string
  summary: string
  formula_changed: boolean
  history_restated: boolean
  changes?: string[]
}
export interface ModelVersions {
  current_model_version: string
  current_formula_version: string
  history: ModelVersionEntry[]
  policy: string
}

export interface Methodology {
  model_version: string
  formula_version: string
  brand: { name: string; slogan_cn: string; slogan_en: string }
  purpose: string
  fwi_formula: string
  cm_formula: string
  fri_formula: string
  factor_weights: Record<FactorKey, number>
  sub_weights: Record<FactorKey, Record<string, number>>
  stages: { range: number[]; cn: string; en: string }[]
  normalisation: string
  missing_data: string
  publish_conditions: string[]
  status_dimensions: Record<string, string>
  data_sources: string[]
  backtest: string
  limitations: string[]
  version_history: ModelVersionEntry[]
}
