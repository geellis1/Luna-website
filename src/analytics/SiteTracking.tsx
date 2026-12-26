import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { notePage } from './attribution'
import { trackClick, trackPage } from './track'

let lastPath = ''

// Page views and link clicks for the whole public site. Shows nothing. Placed
// after RouteEffects in App.tsx so the tab title is already right.
export default function SiteTracking() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (pathname === lastPath) return
    lastPath = pathname
    notePage(pathname)
    trackPage()
  }, [pathname])

  // Capture phase: counted before the click changes the page
  useEffect(() => {
    document.addEventListener('click', trackClick, true)
    return () => document.removeEventListener('click', trackClick, true)
  }, [])

  return null
}
