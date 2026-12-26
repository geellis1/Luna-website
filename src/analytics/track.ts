// Sends events to Google Analytics. The gtag snippet is added to index.html
// at build time when GA4_MEASUREMENT_ID is set (vite.config.ts); without it,
// these do nothing.

declare global {
  interface Window {
    gtag?: (command: 'event', name: string, params: Record<string, string>) => void
  }
}

export function trackPage() {
  window.gtag?.('event', 'page_view', { page_title: document.title, page_location: window.location.href })
}

// Each kind of click is its own event, because Google's realtime report can
// count events by name but not by their details. The dashboard reads these
// names (CLICK_EVENTS in api/_lib/ga.ts).
type ClickEvent = 'click_cta' | 'click_email' | 'click_phone' | 'click_nav' | 'click_footer' | 'click_social'

// For when social links are added: they're recognized by address
const SOCIAL = /(^|\.)(instagram|linkedin|facebook|threads|tiktok|youtube|x|twitter|bsky)\.(com|net|app)$/

// Links are marked in the page with data-track: "cta" on the buttons that
// lead to the contact page, "nav" and "footer" on the areas holding the rest
function clickEvent(link: HTMLAnchorElement): ClickEvent | undefined {
  if (link.protocol === 'mailto:') return 'click_email'
  if (link.protocol === 'tel:') return 'click_phone'
  if (SOCIAL.test(link.hostname)) return 'click_social'
  const area = link.closest<HTMLElement>('[data-track]')?.dataset.track
  if (area === 'cta') return 'click_cta'
  if (area === 'nav') return 'click_nav'
  if (area === 'footer') return 'click_footer'
}

export function trackClick(e: MouseEvent) {
  const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
  const name = link && clickEvent(link)
  if (!link || !name) return
  window.gtag?.('event', name, {
    link_text: (link.innerText.replace(/\s+/g, ' ').trim() || link.querySelector('[aria-label]')?.getAttribute('aria-label') || '').slice(0, 100),
    link_url: link.href,
    page_path: window.location.pathname,
  })
}
