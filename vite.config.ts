import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Google Analytics 4: puts the gtag snippet where index.html says
// <!-- google-analytics -->, using GA4_MEASUREMENT_ID (from .env, or Vercel's
// environment variables). Without the variable nothing is loaded. The private
// /analytics dashboard is never tracked. Page views are sent by
// src/analytics/track.ts, so the automatic first one is off.
function googleAnalytics(id: string | undefined): Plugin {
  if (id && !/^G-[A-Z0-9]+$/.test(id)) throw new Error('GA4_MEASUREMENT_ID should look like G-XXXXXXXXXX.')
  const snippet = `<script>
      if (!/^\\/analytics(\\/|$)/.test(location.pathname)) {
        window.dataLayer = window.dataLayer || []
        window.gtag = function () { dataLayer.push(arguments) }
        gtag('js', new Date())
        gtag('config', '${id}', {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
        })
        var ga = document.createElement('script')
        ga.async = true
        ga.src = 'https://www.googletagmanager.com/gtag/js?id=${id}'
        document.head.appendChild(ga)
      }
    </script>`
  return {
    name: 'google-analytics',
    transformIndexHtml: (html) => html.replace('<!-- google-analytics -->', () => (id ? snippet : '')),
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), googleAnalytics(loadEnv(mode, process.cwd(), 'GA4_MEASUREMENT_ID').GA4_MEASUREMENT_ID)],
}))
