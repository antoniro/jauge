import { useEffect, useState } from 'react'
import type { LatestPrices } from '../data/latestPrices'
import { aged, followPrices, whenOutOfDate } from '../data/latestPrices'

/** How often the prices are asked for again while the app stays open. */
const REFRESH_EVERY_MS = 5 * 60 * 1000

const NONE: LatestPrices = { stations: [], pricesAt: 0, outOfDateSince: null }

/**
 * The stations and their posted prices, kept fresh while the app is open and in view.
 * Empty while loading, and if nothing could be loaded.
 */
export function useStations(): LatestPrices {
  const [loaded, setLoaded] = useState(NONE)
  useEffect(() => {
    let wanted = true
    const latestPrices = followPrices()
    const refresh = async () => {
      if (document.hidden) return
      const latest = await latestPrices()
      if (!wanted || !latest) return
      setLoaded((shown) =>
        shown.stations === latest.stations && shown.outOfDateSince === latest.outOfDateSince ? shown : latest,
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
  // The prices age while they are on screen: an hour after they date from, they are said to be out of date at
  // once, even while a request is still waiting for an answer.
  useEffect(() => {
    if (!loaded.stations.length || loaded.outOfDateSince != null) return
    return whenOutOfDate(loaded, () => setLoaded((shown) => aged(shown)))
  }, [loaded])
  return loaded
}
