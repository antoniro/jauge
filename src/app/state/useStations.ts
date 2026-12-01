import { useEffect, useState } from 'react'
import type { Stations } from '../data/source'
import { loadStations } from '../data/source'

const NONE: Stations = { generatedAt: '', stations: [] }

/** The stations and their current prices, loaded once. Empty while loading, and if nothing could be loaded. */
export function useStations(): Stations {
  const [loaded, setLoaded] = useState(NONE)
  useEffect(() => {
    let wanted = true
    loadStations().then(
      (stations) => wanted && setLoaded(stations),
      () => {}, // stays empty: the screen shows nothing rather than something made up
    )
    return () => {
      wanted = false
    }
  }, [])
  return loaded
}
