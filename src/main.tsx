import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './app/App'

// On the dev server only: /?premiere-visite forgets where the person looked, the tour they saw and what was announced
// to them, so a phone can see the first visit again; /?nouveaute makes them someone who took the tour before
// "Sur mon trajet" was there, to see it announced again
const asked = new URLSearchParams(location.search)
if (import.meta.env.DEV && (asked.has('premiere-visite') || asked.has('nouveaute'))) {
  try {
    if (asked.has('nouveaute')) {
      localStorage.setItem('jauge.tour', JSON.stringify(['prices', 'reference', 'fill', 'settings']))
    } else {
      localStorage.removeItem('jauge.start')
      localStorage.removeItem('jauge.tour')
    }
    localStorage.removeItem('jauge.whatsNew')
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
