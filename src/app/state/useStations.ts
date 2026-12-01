import { useEffect, useState } from 'react'
import { loadStations } from '../data/source'
import type { Station } from '../domain/station'

/** Normally the prices are at most half an hour old. Past this, the screen says when they date from. */
const STALE_AFTER_MS = 60 * 60 * 1000

export interface LoadedStations {
  stations: Station[]
  /** When the prices date from (milliseconds), if that is long enough ago to be worth saying. Null when they are current. */
  staleSince: number | null
}

const NONE: LoadedStations = { stations: [], staleSince: null }

/** The stations and their current prices, loaded once. Empty while loading, and if nothing could be loaded. */
export function useStations(): LoadedStations {
  const [loaded, setLoaded] = useState(NONE)
  useEffect(() => {
    let wanted = true
    loadStations().then(
      ({ stations, generatedAt }) => {
        const since = Date.parse(generatedAt)
        if (wanted) setLoaded({ stations, staleSince: Date.now() - since > STALE_AFTER_MS ? since : null })
      },
      () => {}, // stays empty: the screen shows nothing rather than something made up
    )
    return () => {
      wanted = false
    }
  }, [])
  return loaded
}
