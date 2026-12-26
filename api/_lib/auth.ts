// Sign-in for the Site Analytics dashboard: one password (DASHBOARD_PASSWORD)
// and a signed, HttpOnly cookie that lasts a week. The signing key comes from
// the password, so changing the password signs everyone out.
import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'

const COOKIE = 'luna_analytics'
const WEEK = 7 * 24 * 60 * 60 // seconds

export const passwordReady = () => Boolean(process.env.DASHBOARD_PASSWORD)

const digest = (s: string) => createHash('sha256').update(s).digest()

export const passwordMatches = (given: string) =>
  passwordReady() && timingSafeEqual(digest(given), digest(process.env.DASHBOARD_PASSWORD!))

// Slow to derive on purpose (so a cookie can't be used to guess the password),
// and therefore kept between requests
let cached: { password: string; key: Buffer } | undefined
function signingKey() {
  const password = process.env.DASHBOARD_PASSWORD!
  if (cached?.password !== password) cached = { password, key: scryptSync(password, 'luna-analytics-cookie', 32) }
  return cached.key
}
const sign = (value: string) => createHmac('sha256', signingKey()).update(value).digest('base64url')

function setCookie(res: VercelResponse, value: string, maxAge: number) {
  // Plain http only happens on localhost, where Secure cookies may be refused
  const secure = process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview' ? '; Secure' : ''
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}; Path=/api/analytics; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`,
  )
}

export function signIn(res: VercelResponse) {
  const expires = String(Math.floor(Date.now() / 1000) + WEEK)
  setCookie(res, `${expires}.${sign(expires)}`, WEEK)
}

export const signOut = (res: VercelResponse) => setCookie(res, '', 0)

export function signedIn(req: VercelRequest) {
  if (!passwordReady()) return false
  const [expires = '', signature = ''] = (req.cookies[COOKIE] ?? '').split('.')
  if (!/^\d+$/.test(expires) || Number(expires) * 1000 < Date.now()) return false
  return timingSafeEqual(digest(signature), digest(sign(expires)))
}

// Every dashboard response is private: never cached, never indexed
export function privateResponse(res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
}

// For the data endpoints: true when this is a signed-in GET. Otherwise the
// refusal has already been sent.
export function allowRead(req: VercelRequest, res: VercelResponse) {
  privateResponse(res)
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).json({ error: 'Method not allowed.' })
    return false
  }
  if (!signedIn(req)) {
    res.status(401).json({ error: 'Please sign in.' })
    return false
  }
  return true
}
