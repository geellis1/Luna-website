import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Bars, Columns } from './charts'
import { useFeed, type Feed, type Live, type Report, type Submission } from './data'
import './analytics.css'

// Kelli's private Site Analytics dashboard at /analytics: form submissions,
// live activity, traffic sources, clicks and page views. Behind a password
// (api/analytics/session.ts), not linked from the site, not indexed. Setup:
// docs/ANALYTICS.md.

const periods = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
]

// Event names sent by src/analytics/track.ts
const clickLabels: Record<string, string> = {
  click_cta: 'Contact buttons (Let’s Chat, Let’s Work Together, Start a Conversation)',
  click_email: 'Email links',
  click_phone: 'Phone links',
  click_nav: 'Menu links',
  click_footer: 'Footer links',
}

const HALF_HOUR = 30 * 60 * 1000
const count = (n: number) => n.toLocaleString('en-US')
const total = (ns: number[]) => ns.reduce((sum, n) => sum + n, 0)

export default function Dashboard() {
  const [session, setSession] = useState<'checking' | 'in' | 'out'>('checking')
  const signedOut = useCallback(() => setSession('out'), [])

  useEffect(() => {
    document.title = 'Site Analytics'
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.append(robots)
    fetch('/api/analytics/session')
      .then((res) => res.json())
      .then((body) => setSession(body.signedIn ? 'in' : 'out'))
      .catch(() => setSession('out'))
    return () => robots.remove()
  }, [])

  return (
    <div className="an">
      {session === 'out' && <SignIn onDone={() => setSession('in')} />}
      {session === 'in' && <Panels onSignedOut={signedOut} />}
    </div>
  )
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const password = new FormData(e.currentTarget).get('password')
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/analytics/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) return onDone()
      setError((await res.json()).error)
    } catch {
      setError('Couldn’t sign in. Please try again.')
    }
    setBusy(false)
  }

  return (
    <form className="an-signin" onSubmit={submit}>
      <h1>Site Analytics</h1>
      <label htmlFor="an-password">Password</label>
      <input id="an-password" name="password" type="password" autoComplete="current-password" required autoFocus />
      <button type="submit" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
      <p role="alert">{error}</p>
    </form>
  )
}

function Panels({ onSignedOut }: { onSignedOut: () => void }) {
  const [days, setDays] = useState(7)
  const forms = useFeed<{ submissions: Submission[] }>('submissions', 5, onSignedOut)
  const live = useFeed<Live>('live', 60, onSignedOut)
  const report = useFeed<Report>(`report?days=${days}`, 60, onSignedOut)

  const signOut = async () => {
    const res = await fetch('/api/analytics/session', { method: 'DELETE' }).catch(() => null)
    if (res?.ok) onSignedOut()
  }

  // Whole days, counting today
  const now = forms.asOf ?? 0
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))

  return (
    <>
      <header className="an-head">
        <h1>Site Analytics</h1>
        <button type="button" className="an-link" onClick={signOut}>
          Sign out
        </button>
      </header>

      <LivePanel live={live} forms={forms} />

      <div className="an-periods" role="group" aria-label="Period">
        {periods.map((p) => (
          <button key={p.days} type="button" aria-pressed={p.days === days} onClick={() => setDays(p.days)}>
            {p.label}
          </button>
        ))}
      </div>

      <Panel title="Form submissions" feed={forms} wide>
        {({ submissions }) => <Submissions items={submissions.filter((s) => s.at >= start.getTime())} now={now} />}
      </Panel>

      <div className="an-grid">
        <Panel title="Traffic" feed={report} wide note="Google can take a day or two to finish counting recent visits.">
          {(r) => <Traffic report={r} days={days} />}
        </Panel>
        <Panel title="Clicks" feed={report}>
          {(r) => <Clicks clicks={r.clicks} />}
        </Panel>
        <Panel title="Page views by page" feed={report}>
          {(r) => (r.pages.length ? <Bars items={r.pages.map((p) => ({ label: p.path, value: p.views }))} /> : <Empty />)}
        </Panel>
      </div>
    </>
  )
}

const Empty = () => <p className="an-quiet">Nothing in this period yet.</p>

// A titled box that covers loading, setup and connection problems
function Panel<T>({
  title,
  feed,
  note,
  wide,
  children,
}: {
  title: string
  feed: Feed<T>
  note?: string
  wide?: boolean
  children: (data: T) => ReactNode
}) {
  return (
    <section className={`an-panel${wide ? ' an-panel--wide' : ''}`}>
      <h2>{title}</h2>
      <FeedStatus feed={feed} />
      {feed.data && children(feed.data)}
      {feed.data && note && <p className="an-quiet">{note}</p>}
    </section>
  )
}

function FeedStatus({ feed }: { feed: Feed<unknown> }) {
  if (feed.setup) {
    return <p className="an-quiet">Not connected yet. Set up {feed.setup} in Vercel (see docs/ANALYTICS.md).</p>
  }
  if (feed.problem) {
    return (
      <p className="an-problem" role="status">
        {feed.problem} {feed.data ? 'Showing the last update. ' : ''}Trying again shortly.
      </p>
    )
  }
  return feed.data ? null : <p className="an-quiet">Loading…</p>
}

// The realtime report knows pages by tab title only
const pageName = (title: string) =>
  title === 'Luna Civic Strategies' ? 'Home' : title.replace(/ \| Luna Civic Strategies$/, '') || 'Untitled'

function LivePanel({ live, forms }: { live: Feed<Live>; forms: Feed<{ submissions: Submission[] }> }) {
  const recent = forms.data?.submissions.filter((s) => (forms.asOf ?? 0) - s.at < HALF_HOUR).length
  const l = live.data
  return (
    <section className="an-panel an-live">
      <h2>Live</h2>
      <div className="an-tiles">
        <Tile label="People on the site now" value={l?.now} main />
        <Tile label="Form submissions, last 30 minutes" value={recent} />
        <Tile label="Page views, last 30 minutes" value={l && total(l.minutes)} />
        <Tile label="Clicks, last 30 minutes" value={l && total(Object.values(l.clicks))} />
      </div>
      <FeedStatus feed={live} />
      {l && (
        <div className="an-live__detail">
          <div>
            <h3>Page views each minute</h3>
            <Columns
              unit="page views"
              summary={`Page views each minute for the last 30 minutes: ${total(l.minutes)} in all.`}
              items={l.minutes.map((value, i) => ({ label: i === 29 ? 'This minute' : `${29 - i} min ago`, value }))}
            />
          </div>
          <div>
            <h3>Pages, last 30 minutes</h3>
            {l.pages.length ? (
              <table>
                <thead>
                  <tr>
                    <th scope="col">Page</th>
                    <th scope="col" className="an-num">
                      Here now
                    </th>
                    <th scope="col" className="an-num">
                      Views
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {l.pages.map((p) => (
                    <tr key={p.title}>
                      <td>{pageName(p.title)}</td>
                      <td className="an-num">{count(p.now)}</td>
                      <td className="an-num">{count(p.views)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="an-quiet">No one in the last 30 minutes.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Tile({ label, value, main }: { label: string; value?: number; main?: boolean }) {
  return (
    <p className={`an-tile${main ? ' an-tile--main' : ''}`}>
      <strong>{value === undefined ? '–' : count(value)}</strong>
      {label}
    </p>
  )
}

const when = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Submissions({ items, now }: { items: Submission[]; now: number }) {
  if (!items.length) return <Empty />
  return (
    <div className="an-scroll">
      <table className="an-forms">
        <thead>
          <tr>
            <th scope="col">Received</th>
            <th scope="col">Name</th>
            <th scope="col">Interested in</th>
            <th scope="col">Source</th>
            <th scope="col">Came from</th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => (
            <tr key={s.id}>
              <td>
                {when.format(s.at)}
                {now - s.at < HALF_HOUR && <span className="an-new">New</span>}
              </td>
              <td>
                {s.name}
                <small>{s.organization}</small>
              </td>
              <td>{s.services.join(', ')}</td>
              <td>
                {s.source ? `${s.source} / ${s.medium || 'not set'}` : 'Unknown'}
                {[s.campaign, s.term, s.content].filter(Boolean).map((tag) => (
                  <small key={tag}>{tag}</small>
                ))}
              </td>
              <td>
                {s.fromPage || s.page || 'Unknown'}
                {s.landingPage && <small>First page: {s.landingPage}</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })

// Google leaves out days with no visits; put them back as zeros
function everyDay(daily: Report['daily'], days: number) {
  const views = new Map(daily.map((d) => [d.date, d.views]))
  return Array.from({ length: days }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (days - 1 - i))
    const key = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    return { label: day.format(d), value: views.get(key) ?? 0 }
  })
}

function Traffic({ report, days }: { report: Report; days: number }) {
  const views = total(report.daily.map((d) => d.views))
  if (!report.sources.length && !views) return <Empty />
  // Google's own words for "nothing here", in plainer ones
  const plain = (s: string) => ({ '(direct)': 'Direct', '(none)': 'None', '(not set)': 'Not set', '(organic)': 'None', '(referral)': 'None' })[s] ?? s
  return (
    <>
      <div className="an-tiles">
        <Tile label="Visits" value={total(report.daily.map((d) => d.visits))} />
        <Tile label="Page views" value={views} />
      </div>
      {days > 1 && (
        <>
          <h3>Page views each day</h3>
          <Columns
            unit="page views"
            summary={`Page views each day for the last ${days} days: ${views} in all.`}
            items={everyDay(report.daily, days)}
          />
        </>
      )}
      <div className="an-split">
        <div>
          <h3>Visits by channel</h3>
          <Bars items={report.channels.map((c) => ({ label: c.name, value: c.visits }))} />
        </div>
        <div>
          <h3>Visits by source</h3>
          <div className="an-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Medium</th>
                  <th scope="col">Campaign</th>
                  <th scope="col" className="an-num">
                    Visits
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.sources.map((s) => (
                  <tr key={`${s.source}|${s.medium}|${s.campaign}`}>
                    <td>{plain(s.source)}</td>
                    <td>{plain(s.medium)}</td>
                    <td>{s.campaign === '(direct)' ? 'None' : plain(s.campaign)}</td>
                    <td className="an-num">{count(s.visits)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  )
}

function Clicks({ clicks }: { clicks: Record<string, number> }) {
  const items = Object.entries(clickLabels).map(([name, label]) => ({ label, value: clicks[name] ?? 0 }))
  // The site has no social links yet
  if (clicks.click_social) items.push({ label: 'Social links', value: clicks.click_social })
  return <Bars items={items.sort((a, b) => b.value - a.value)} />
}
