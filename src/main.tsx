import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'

// On the dev server only: /?premiere-visite forgets where the person looked and the tour they saw, so a phone can see
// the first visit again
if (import.meta.env.DEV && new URLSearchParams(location.search).has('premiere-visite')) {
  try {
    localStorage.removeItem('jauge.start')
    localStorage.removeItem('jauge.tour')
  } catch {
    // private browsing: nothing was kept anyway
  }
  history.replaceState(null, '', location.pathname)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
