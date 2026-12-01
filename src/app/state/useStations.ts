import { useEffect, useState } from 'react'
import type { Stations } from '../data/source'
import { loadStations } from '../data/source'
import type { Station } from '../domain/station'

/** The collector saves prices at least every half hour. Older than this, they are out of date and the screen says so. */
const OUT_OF_DATE_AFTER_MS = 60 * 60 * 1000
/** How often the prices are asked for again while the app stays open. */
const REFRESH_EVERY_MS = 5 * 60 * 1000

export interface LoadedStations {
  stations: Station[]
  /** When the prices date from (milliseconds), if they are out of date. Null when they are fresh. */
  outOfDateSince: number | null
}

const NONE: LoadedStations = { stations: [], outOfDateSince: null }

/**
 * The stations and their posted prices, kept fresh while the app is open and in view.
 * Empty while loading, and if nothing could be loaded.
 */
export function useStations(): LoadedStations {
  const [loaded, setLoaded] = useState(NONE)
  useEffect(() => {
    let wanted = true
    let latest: Stations | null = null
    const refresh = async () => {
      if (document.hidden) return
      const answer = await loadStations().catch(() => null)
      if (!wanted) return
      // a failed refresh can answer with the older copy shipped with the site: what we have stays
      if (answer && (!latest || answer.generatedAt > latest.generatedAt)) latest = answer
      if (!latest) return
      const since = Date.parse(latest.generatedAt)
      const outOfDateSince = Date.now() - since > OUT_OF_DATE_AFTER_MS ? since : null
      const { stations } = latest
      setLoaded((shown) =>
        shown.stations === stations && shown.outOfDateSince === outOfDateSince ? shown : { stations, outOfDateSince },
      )
    }
    refresh()
    const timer = setInterval(refresh, REFRESH_EVERY_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      wanted = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return loaded
}
