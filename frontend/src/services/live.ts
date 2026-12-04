/**
 * Live index feed.
 *
 * When VITE_LIVE_API points at the FWI live service, `latest/market/assets/...`
 * are read from it on every poll, so the index moves on a 5-minute server-side
 * cadence instead of waiting for a Pages deploy. Any failure (service cold,
 * network blocked, CORS) falls back to the committed static JSON after a short
 * cooldown, so the site never shows a blank or an error page.
 */
const RAW = (import.meta.env.VITE_LIVE_API as string | undefined) ?? ''

/** Base URL without trailing slash; empty string disables live mode entirely. */
export const LIVE_BASE = RAW.trim().replace(/\/+$/, '')

export type LiveMode = 'off' | 'live' | 'fallback'

export type LiveState = {
  mode: LiveMode
  /** epoch ms of the last successful live fetch */
  lastOk: number | null
  lastError: string | null
  consecutiveFailures: number
  /** age of the server-side snapshot, seconds (from X-FWI-Data-Age) */
  dataAge: number | null
  generatedAt: string | null
}

type Listener = (state: LiveState) => void

const FAILURE_THRESHOLD = 3
const COOLDOWN_MS = 60_000

let state: LiveState = {
  mode: LIVE_BASE ? 'live' : 'off',
  lastOk: null,
  lastError: null,
  consecutiveFailures: 0,
  dataAge: null,
  generatedAt: null,
}

let cooldownUntil = 0
const listeners = new Set<Listener>()

export function getLiveState(): LiveState {
  return state
}

export function subscribeLive(fn: Listener): () => void {
  listeners.add(fn)
  fn(state)
  return () => { listeners.delete(fn) }
}

function emit(patch: Partial<LiveState>) {
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn(state))
}

function numOrNull(v: string | null): number | null {
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/**
 * Fetch a dataset from the live service. Throws when live data is unavailable
 * or cooling down, so callers can fall back to the static file.
 */
export async function fetchLive<T>(file: string, timeoutMs = 5000): Promise<T> {
  if (!LIVE_BASE) throw new Error('live API not configured')
  if (state.mode === 'fallback' && Date.now() < cooldownUntil) {
    throw new Error('live API cooling down')
  }

  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(`${LIVE_BASE}/v1/${file}?cb=${Date.now()}`, {
      signal: ctl.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`live HTTP ${res.status}`)
    const data = (await res.json()) as T

    const age = numOrNull(res.headers.get('X-FWI-Data-Age'))
    emit({
      mode: 'live',
      lastOk: Date.now(),
      lastError: null,
      consecutiveFailures: 0,
      dataAge: age,
      generatedAt: res.headers.get('X-FWI-Generated-At'),
    })
    return data
  } catch (e) {
    const failures = state.consecutiveFailures + 1
    const drop = failures >= FAILURE_THRESHOLD
    if (drop) cooldownUntil = Date.now() + COOLDOWN_MS
    emit({
      mode: drop ? 'fallback' : state.mode,
      consecutiveFailures: failures,
      lastError: (e as Error).message,
    })
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** Poll interval used by the UI while live mode is healthy. */
export const LIVE_POLL_MS = 15_000
