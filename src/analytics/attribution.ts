// How this visitor found the site: UTM tags or, without them, the referring
// site. Noted on their first visit and kept in their own browser, then sent
// along if they submit the contact form. Google Analytics works out its own
// version separately.

type Origin = {
  source: string
  medium: string
  campaign: string
  term: string
  content: string
  referrer: string
  landingPage: string
}

const KEY = 'luna-origin'
const KEEP_MS = 90 * 24 * 60 * 60 * 1000

const SEARCH_ENGINES = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex|startpage|qwant|search\.brave)\.[a-z.]+$/

function readOrigin(): Origin {
  const params = new URLSearchParams(window.location.search)
  const utm = (name: string) => (params.get(`utm_${name}`) ?? '').trim().slice(0, 200)

  let referrer = ''
  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, '')
    if (host !== window.location.hostname.replace(/^www\./, '')) referrer = host
  } catch {
    // No referrer
  }

  let source = utm('source')
  let medium = utm('medium')
  if (!source && !medium) {
    const search = referrer.match(SEARCH_ENGINES)
    source = search ? search[2].replace('search.', '') : referrer || 'direct'
    medium = search ? 'organic' : referrer ? 'referral' : 'none'
  }
  return {
    source,
    medium,
    campaign: utm('campaign'),
    term: utm('term'),
    content: utm('content'),
    referrer,
    landingPage: window.location.pathname,
  }
}

// The first visit counts, except that a visit with a known source replaces an
// earlier "direct" one, which says nothing about how they heard of Luna
function firstOrigin(): Origin {
  const current = readOrigin()
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; origin: Origin } | null
    if (saved && Date.now() - saved.at < KEEP_MS) {
      if (saved.origin.source !== 'direct' || current.source === 'direct') return saved.origin
    }
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), origin: current }))
  } catch {
    // Storage blocked: this visit's origin is all there is
  }
  return current
}

let origin: Origin | undefined
let page = ''
let fromPage = ''

// Called on each page change (SiteTracking.tsx)
export function notePage(pathname: string) {
  origin ??= firstOrigin()
  if (pathname === page) return
  fromPage = page
  page = pathname
}

// What the contact form sends with a submission
export const attribution = () => ({ ...origin, page, fromPage })
