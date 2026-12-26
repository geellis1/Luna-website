import { useEffect, useState } from 'react'

// What the dashboard's endpoints (api/analytics/) send back

export type Submission = {
  id: string
  at: number
  name: string
  organization: string
  services: string[]
  source: string
  medium: string
  campaign: string
  term: string
  content: string
  referrer: string
  landingPage: string
  fromPage: string
  page: string
}

export type Live = {
  now: number
  minutes: number[] // page views per minute, oldest first
  pages: { title: string; now: number; views: number }[]
  clicks: Record<string, number>
}

export type Report = {
  daily: { date: string; views: number; visits: number }[]
  channels: { name: string; visits: number }[]
  sources: { source: string; medium: string; campaign: string; visits: number }[]
  pages: { path: string; views: number }[]
  clicks: Record<string, number>
}

export type Feed<T> = {
  data?: T
  asOf?: number // when `data` arrived
  problem?: string // couldn't refresh; `data` may still hold the last good answer
  setup?: string // what still has to be set up
}

// Loads an endpoint and keeps it fresh while the tab is showing
export function useFeed<T>(path: string, everySeconds: number, onSignedOut: () => void): Feed<T> {
  const [state, setState] = useState<Feed<T> & { path: string }>({ path })

  useEffect(() => {
    const stop = new AbortController()

    const load = async () => {
      try {
        const res = await fetch(`/api/analytics/${path}`, { signal: stop.signal })
        const body = await res.json()
        if (stop.signal.aborted) return
        if (res.status === 401) onSignedOut()
        else if (body.setup) setState({ path, setup: body.setup })
        else if (!res.ok) throw new Error(body.error)
        else setState({ path, data: body as T, asOf: Date.now() })
      } catch (err) {
        if (stop.signal.aborted) return
        const problem = (err instanceof Error && err.message) || 'Couldn’t refresh.'
        setState((last) => (last.path === path ? { ...last, problem } : { path, problem }))
      }
    }
    const loadIfShowing = () => {
      if (!document.hidden) load()
    }

    load()
    const timer = window.setInterval(loadIfShowing, everySeconds * 1000)
    document.addEventListener('visibilitychange', loadIfShowing)
    return () => {
      stop.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', loadIfShowing)
    }
  }, [path, everySeconds, onSignedOut])

  // Another path's answer (the previous period) is never shown as this one's
  return state.path === path ? state : {}
}
