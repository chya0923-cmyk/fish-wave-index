import type {
  Aggregates, Assets, Attribution, Backtest, DataStatus, Events, Heatmap, History,
  Latest, Market, Methodology, Mirror, ModelVersions, Report,
} from '../types'
import { fetchLive, getLiveState, LIVE_BASE } from './live'

const BASE = `${import.meta.env.BASE_URL}data/`

/** Datasets the live service can serve; everything else stays static. */
const LIVE_FILES = new Set([
  'latest.json',
  'market.json',
  'assets.json',
  'factors.json',
  'data_status.json',
  'heatmap.json',
  'events.json',
  'attribution.json',
  'mirror.json',
])

export class DataError extends Error {
  constructor(message: string) { super(message); this.name = 'DataError' }
}

async function getStatic<T>(file: string): Promise<T> {
  const url = `${BASE}${file}?t=${Date.now()}`
  try {
    const res = await fetch(url, { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!data || typeof data !== 'object') throw new Error('empty payload')
    return data as T
  } catch (e) {
    throw new DataError(`无法读取 ${file}: ${(e as Error).message}`)
  }
}

async function getJson<T>(file: string): Promise<T> {
  if (LIVE_BASE && LIVE_FILES.has(file) && getLiveState().mode !== 'off') {
    try {
      return await fetchLive<T>(file)
    } catch {
      // Live service unreachable — fall through to the committed snapshot.
    }
  }
  return getStatic<T>(file)
}

export const api = {
  latest: () => getJson<Latest>('latest.json'),
  history: () => getJson<History>('history.json'),
  historyWeekly: () => getJson<Aggregates>('history_weekly.json'),
  historyMonthly: () => getJson<Aggregates>('history_monthly.json'),
  market: () => getJson<Market>('market.json'),
  dataStatus: () => getJson<DataStatus>('data_status.json'),
  assets: () => getJson<Assets>('assets.json'),
  backtest: () => getJson<Backtest>('backtest.json'),
  attribution: () => getJson<Attribution>('attribution.json'),
  mirror: () => getJson<Mirror>('mirror.json'),
  heatmap: () => getJson<Heatmap>('heatmap.json'),
  events: () => getJson<Events>('events.json'),
  report: () => getJson<Report>('report.json'),
  modelVersions: () => getJson<ModelVersions>('model_versions.json'),
  methodology: () => getJson<Methodology>('methodology.json'),
  snapshot: (type: 'daily' | 'weekly' | 'monthly', id: string) =>
    getJson<Latest>(`snapshots/${type}/${id}.json`),
}

/** True for datasets that keep refreshing while the page is open. */
export const isLiveFile = (file: string) => LIVE_FILES.has(file)
