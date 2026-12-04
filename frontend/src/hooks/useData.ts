import { useEffect, useRef, useState } from 'react'
import { api } from '../services/api'
import { getLiveState, LIVE_BASE, LIVE_POLL_MS } from '../services/live'

type Options = {
  /** Keep this dataset fresh while the page is open (needs VITE_LIVE_API). */
  live?: boolean
}

export function useData<T>(loader: () => Promise<T>, deps: unknown[] = [], options: Options = {}) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const live = Boolean(options.live && LIVE_BASE)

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

  // Background refresh: swaps the payload in place (no skeleton flash), pauses
  // while the tab is hidden, and keeps the last good value if a poll fails.
  useEffect(() => {
    if (!live) return
    let alive = true
    const tick = async () => {
      if (document.hidden) return
      if (getLiveState().mode === 'off') return
      try {
        const d = await loaderRef.current()
        if (alive) { setData(d); setError(null) }
      } catch {
        /* keep the previous snapshot on screen */
      }
    }
    const timer = window.setInterval(tick, LIVE_POLL_MS)
    const onVisible = () => { if (!document.hidden) void tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, ...deps])

  return { data, error, loading }
}

export const useLatest = () => useData(api.latest, [], { live: true })
export const useHistory = () => useData(api.history)
export const useHistoryWeekly = () => useData(api.historyWeekly)
export const useHistoryMonthly = () => useData(api.historyMonthly)
export const useMarket = () => useData(api.market, [], { live: true })
export const useDataStatus = () => useData(api.dataStatus, [], { live: true })
export const useAssets = () => useData(api.assets, [], { live: true })
export const useBacktest = () => useData(api.backtest)
export const useAttribution = () => useData(api.attribution, [], { live: true })
export const useMirror = () => useData(api.mirror, [], { live: true })
export const useHeatmap = () => useData(api.heatmap, [], { live: true })
export const useEvents = () => useData(api.events, [], { live: true })
export const useReport = () => useData(api.report)
export const useModelVersions = () => useData(api.modelVersions)
export const useMethodology = () => useData(api.methodology)
