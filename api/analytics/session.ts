// Dashboard sign-in (POST { password }), sign-out (DELETE), and whether this
// browser is signed in (GET).
import { createHash } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { passwordMatches, passwordReady, privateResponse, signedIn, signIn, signOut } from '../_lib/auth.js'
import { clearAttempts, countAttempt, storeReady } from '../_lib/store.js'

const MAX_ATTEMPTS = 10
const WINDOW = 15 * 60 // seconds

export default async function handler(req: VercelRequest, res: VercelResponse) {
  privateResponse(res)

  if (req.method === 'GET') return res.status(200).json({ signedIn: signedIn(req) })
  if (req.method === 'DELETE') {
    signOut(res)
    return res.status(200).json({ ok: true })
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, DELETE')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  if (!passwordReady()) {
    return res.status(503).json({ error: 'The dashboard has no password yet. Set DASHBOARD_PASSWORD in Vercel.' })
  }

  // Limit guesses per visitor. The address is hashed and forgotten after 15
  // minutes. If the store is down, sign-in still works.
  const who = createHash('sha256').update(String(req.headers['x-real-ip'] ?? 'local')).digest('hex').slice(0, 24)
  if (storeReady()) {
    const attempts = await countAttempt(who, WINDOW).catch((err) => {
      console.error('Sign-in limit unavailable:', err)
      return 0
    })
    if (attempts > MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Too many tries. Please wait 15 minutes and try again.' })
    }
  }

  const password = (req.body as { password?: unknown } | undefined)?.password
  if (typeof password !== 'string' || !passwordMatches(password)) {
    return res.status(401).json({ error: 'That password isn’t right.' })
  }

  if (storeReady()) await clearAttempts(who).catch(() => {})
  signIn(res)
  return res.status(200).json({ ok: true })
}
