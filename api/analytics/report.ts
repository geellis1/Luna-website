// Traffic, page views and clicks over a period: GET ?days=1|7|30|90
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allowRead } from '../_lib/auth.js'
import { clicksOnly, gaReady, runReport } from '../_lib/ga.js'

const PERIODS = [1, 7, 30, 90]

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowRead(req, res)) return
  if (!gaReady()) return res.status(503).json({ setup: 'GA4_PROPERTY_ID and GA4_SERVICE_ACCOUNT_JSON' })
  const days = PERIODS.includes(Number(req.query.days)) ? Number(req.query.days) : 7
  const mostFirst = (metricName: string) => ({ orderBys: [{ metric: { metricName }, desc: true }] })
  try {
    const [daily, channels, sources, pages, clicks] = await Promise.all([
      runReport(days, ['date'], ['screenPageViews', 'sessions'], {
        orderBys: [{ dimension: { dimensionName: 'date' } }],
      }),
      runReport(days, ['sessionDefaultChannelGroup'], ['sessions'], mostFirst('sessions')),
      runReport(
        days,
        ['sessionSource', 'sessionMedium', 'sessionCampaignName'],
        ['sessions'],
        mostFirst('sessions'),
      ),
      runReport(days, ['pagePath'], ['screenPageViews'], mostFirst('screenPageViews')),
      runReport(days, ['eventName'], ['eventCount'], { dimensionFilter: clicksOnly }),
    ])
    return res.status(200).json({
      // date is YYYYMMDD; days with no visits are left out
      daily: daily.map((r) => ({ date: r.dimensions[0], views: r.metrics[0], visits: r.metrics[1] })),
      channels: channels.map((r) => ({ name: r.dimensions[0], visits: r.metrics[0] })),
      sources: sources.map((r) => ({
        source: r.dimensions[0],
        medium: r.dimensions[1],
        campaign: r.dimensions[2],
        visits: r.metrics[0],
      })),
      pages: pages.map((r) => ({ path: r.dimensions[0], views: r.metrics[0] })),
      clicks: Object.fromEntries(clicks.map((r) => [r.dimensions[0], r.metrics[0]])),
    })
  } catch (err) {
    console.error('Report unavailable:', err)
    return res.status(502).json({ error: 'Couldn’t reach Google Analytics. Details are in Vercel’s logs.' })
  }
}
