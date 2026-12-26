// Reads Google Analytics 4 through its Data API, as a service account. Runs on
// the server only, so the credentials never reach the browser.
//
// Env vars:
//   GA4_PROPERTY_ID           the property's number (not the G- measurement ID)
//   GA4_SERVICE_ACCOUNT_JSON  the service account's key file, pasted whole
import { createSign } from 'node:crypto'

const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'

// The click events the site sends (src/analytics/track.ts)
export const CLICK_EVENTS = ['click_cta', 'click_email', 'click_phone', 'click_nav', 'click_footer', 'click_social']
export const clicksOnly = {
  filter: { fieldName: 'eventName', inListFilter: { values: CLICK_EVENTS } },
}

export const gaReady = () => Boolean(process.env.GA4_PROPERTY_ID && process.env.GA4_SERVICE_ACCOUNT_JSON)

let token: { value: string; expires: number } | undefined

async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value
  let account: { client_email?: string; private_key?: string }
  try {
    account = JSON.parse(process.env.GA4_SERVICE_ACCOUNT_JSON!)
  } catch {
    // Don't pass the parser's message on: it can quote the key
    throw new Error('GA4_SERVICE_ACCOUNT_JSON is not valid JSON.')
  }
  if (!account.client_email || !account.private_key) {
    throw new Error('GA4_SERVICE_ACCOUNT_JSON is missing client_email or private_key.')
  }
  const now = Math.floor(Date.now() / 1000)
  const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const claims = { iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}`
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url')
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Google sign-in: ${res.status} ${(await res.text()).slice(0, 300)}`)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  token = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 }
  return token.value
}

export type Row = { dimensions: string[]; metrics: number[] }

async function report(method: 'runReport' | 'runRealtimeReport', body: object): Promise<Row[]> {
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${process.env.GA4_PROPERTY_ID}:${method}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    },
  )
  if (!res.ok) throw new Error(`Google Analytics: ${res.status} ${(await res.text()).slice(0, 300)}`)
  const { rows = [] } = (await res.json()) as {
    rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[]
  }
  return rows.map((r) => ({
    dimensions: (r.dimensionValues ?? []).map((d) => d.value),
    metrics: (r.metricValues ?? []).map((m) => Number(m.value)),
  }))
}

const named = (names: string[]) => names.map((name) => ({ name }))

export const runReport = (days: number, dimensions: string[], metrics: string[], extra: object = {}) =>
  report('runReport', {
    dateRanges: [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }],
    dimensions: named(dimensions),
    metrics: named(metrics),
    limit: 100,
    ...extra,
  })

// The last `minutes` minutes (Google allows up to 30)
export const runRealtimeReport = (minutes: number, dimensions: string[], metrics: string[], extra: object = {}) =>
  report('runRealtimeReport', {
    minuteRanges: [{ startMinutesAgo: minutes - 1, endMinutesAgo: 0 }],
    dimensions: named(dimensions),
    metrics: named(metrics),
    limit: 100,
    ...extra,
  })
