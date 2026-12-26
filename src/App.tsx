import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import SiteTracking from './analytics/SiteTracking'
import Footer from './components/Footer'
import Nav from './components/Nav'
import SectionExplorer from './components/SectionExplorer'
import About from './pages/About'
import Contact from './pages/Contact'
import Home from './pages/home/Home'
import Privacy from './pages/Privacy'
import ReviewPage from './pages/review/ReviewPage'
import Services from './pages/Services'

// The private dashboard loads only when it's opened
const Dashboard = lazy(() => import('./pages/analytics/Dashboard'))

const titles: Record<string, string> = {
  '/': 'Luna Civic Strategies',
  '/about': 'About | Luna Civic Strategies',
  '/services': 'Services | Luna Civic Strategies',
  '/contact': 'Contact | Luna Civic Strategies',
  '/review': 'Design Review | Luna Civic Strategies',
  '/privacy': 'Privacy Policy: Luna Client Dashboard | Luna Civic Strategies',
}

// Scroll to top (or to #anchor) and set the tab title on each page change
function RouteEffects() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    document.title = titles[pathname] ?? titles['/']
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView()
    } else {
      window.scrollTo(0, 0)
    }
  }, [pathname, hash])
  return null
}

export default function App() {
  const { pathname } = useLocation()
  // Private, password-protected: no nav or footer, not tracked, not linked
  if (/^\/analytics\/?$/.test(pathname)) {
    return (
      <Suspense fallback={null}>
        <Dashboard />
      </Suspense>
    )
  }
  return (
    <>
      <RouteEffects />
      <SiteTracking />
      <Nav />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/services" element={<Services />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <Footer />
      <SectionExplorer />
    </>
  )
}
