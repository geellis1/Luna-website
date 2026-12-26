// The last 30 minutes, from Google Analytics' realtime report. Realtime data
// knows page titles but not addresses, and has no traffic sources.
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allowRead } from '../_lib/auth.js'
import { clicksOnly, gaReady, runRealtimeReport } from '../_lib/ga.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowRead(req, res)) return
  if (!gaReady()) return res.status(503).json({ setup: 'GA4_PROPERTY_ID and GA4_SERVICE_ACCOUNT_JSON' })
  try {
    const [now, nowByPage, minutes, pages, clicks] = await Promise.all([
      runRealtimeReport(5, [], ['activeUsers']),
      runRealtimeReport(5, ['unifiedScreenName'], ['activeUsers']),
      runRealtimeReport(30, ['minutesAgo'], ['screenPageViews']),
      runRealtimeReport(30, ['unifiedScreenName'], ['screenPageViews']),
      runRealtimeReport(30, ['eventName'], ['eventCount'], { dimensionFilter: clicksOnly }),
    ])
    const nowOn = new Map(nowByPage.map((r) => [r.dimensions[0], r.metrics[0]]))
    const viewsAt = new Map(minutes.map((r) => [Number(r.dimensions[0]), r.metrics[0]]))
    return res.status(200).json({
      now: now[0]?.metrics[0] ?? 0,
      // Oldest first: 29 minutes ago to this minute
      minutes: Array.from({ length: 30 }, (_, i) => viewsAt.get(29 - i) ?? 0),
      pages: [...new Set([...pages.map((r) => r.dimensions[0]), ...nowOn.keys()])].map((title) => ({
        title,
        now: nowOn.get(title) ?? 0,
        views: pages.find((r) => r.dimensions[0] === title)?.metrics[0] ?? 0,
      })),
      clicks: Object.fromEntries(clicks.map((r) => [r.dimensions[0], r.metrics[0]])),
    })
  } catch (err) {
    console.error('Live view unavailable:', err)
    return res.status(502).json({ error: 'Couldn’t reach Google Analytics. Details are in Vercel’s logs.' })
  }
}
