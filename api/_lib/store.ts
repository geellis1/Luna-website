// The small store behind the Site Analytics dashboard: Upstash Redis, reached
// over its REST API (no package needed). Holds one entry per contact form
// submission, plus short-lived counters that slow down password guessing.
//
// Env vars, added to the project by the Upstash integration in Vercel:
//   KV_REST_API_URL, KV_REST_API_TOKEN
//   (or UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN)

// What the dashboard keeps about a submission. No email address, phone number
// or message: those stay in the email and the sheet.
export type SubmissionEvent = {
  id: string
  at: number // ms since 1970
  name: string
  organization: string
  services: string[]
  source: string
  medium: string
  campaign: string
  term: string
  content: string
  referrer: string // the referring site's host name
  landingPage: string // first page of the visit that brought them
  fromPage: string // page they were on before the contact page
  page: string // page with the form
}

const KEEP_MS = 400 * 24 * 60 * 60 * 1000 // about 13 months

// Preview and local submissions never mix with the live site's
const prefix = () => `luna:${process.env.VERCEL_ENV || 'development'}`

const config = () => ({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
})

export const storeReady = () => Boolean(config().url && config().token)

// Runs the commands in order in one request and returns their results
async function run(...commands: (string | number)[][]): Promise<unknown[]> {
  const { url, token } = config()
  if (!url || !token) throw new Error('The submissions store is not configured.')
  const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(3000), // never hold up the contact form
  })
  if (!res.ok) throw new Error(`Store: ${res.status}`)
  const results = (await res.json()) as { result?: unknown; error?: string }[]
  return results.map((r) => {
    if (r.error) throw new Error(`Store: ${r.error}`)
    return r.result
  })
}

export async function recordSubmission(event: SubmissionEvent) {
  if (!storeReady()) return
  const key = `${prefix()}:submissions`
  await run(['ZADD', key, event.at, JSON.stringify(event)], ['ZREMRANGEBYSCORE', key, 0, Date.now() - KEEP_MS])
}

// Newest first
export async function submissionsSince(since: number): Promise<SubmissionEvent[]> {
  const [rows] = await run(['ZRANGE', `${prefix()}:submissions`, '+inf', since, 'BYSCORE', 'REV', 'LIMIT', 0, 500])
  return (rows as string[]).map((row) => JSON.parse(row) as SubmissionEvent)
}

// Counts a sign-in attempt; the count clears itself after `seconds`
export async function countAttempt(who: string, seconds: number): Promise<number> {
  const key = `${prefix()}:login:${who}`
  const [, count] = await run(['SET', key, 0, 'EX', seconds, 'NX'], ['INCR', key])
  return Number(count)
}

export async function clearAttempts(who: string) {
  await run(['DEL', `${prefix()}:login:${who}`])
}
