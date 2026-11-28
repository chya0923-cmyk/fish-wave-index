import { useEffect, useState } from 'react'
import { api } from '../services/api'

export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    loader()
      .then((d) => { if (alive) { setData(d); setError(null) } })
      .catch((e) => { if (alive) setError((e as Error).message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, loading }
}

export const useLatest = () => useData(api.latest)
export const useHistory = () => useData(api.history)
export const useMarket = () => useData(api.market)
export const useDataStatus = () => useData(api.dataStatus)
export const useAssets = () => useData(api.assets)
export const useBacktest = () => useData(api.backtest)
