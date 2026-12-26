// Contact form submissions for the dashboard: the last 90 days
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allowRead } from '../_lib/auth.js'
import { storeReady, submissionsSince } from '../_lib/store.js'

const PERIOD_MS = 91 * 24 * 60 * 60 * 1000 // a day over, so 90 whole days are always covered

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowRead(req, res)) return
  if (!storeReady()) return res.status(503).json({ setup: 'the Upstash Redis store' })
  try {
    return res.status(200).json({ submissions: await submissionsSince(Date.now() - PERIOD_MS) })
  } catch (err) {
    console.error('Submissions unavailable:', err)
    return res.status(502).json({ error: 'Couldn’t load form submissions.' })
  }
}
