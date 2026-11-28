import type { Assets, Backtest, DataStatus, History, Latest, Market } from '../types'

const BASE = `${import.meta.env.BASE_URL}data/`

export class DataError extends Error {
  constructor(message: string) { super(message); this.name = 'DataError' }
}

async function getJson<T>(file: string): Promise<T> {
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

export const api = {
  latest: () => getJson<Latest>('latest.json'),
  history: () => getJson<History>('history.json'),
  market: () => getJson<Market>('market.json'),
  dataStatus: () => getJson<DataStatus>('data_status.json'),
  assets: () => getJson<Assets>('assets.json'),
  backtest: () => getJson<Backtest>('backtest.json'),
  snapshot: (type: 'daily' | 'weekly' | 'monthly', id: string) =>
    getJson<Latest>(`snapshots/${type}/${id}.json`),
}
