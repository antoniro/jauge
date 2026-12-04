// Wide screens: the station under the mouse (or the keyboard), wherever that is: on its row or its card in the
// column, or on its price on the map. One station at a time. Whoever else shows that station lights up with it:
// its price on the map for a row, its row for a price. The map also says where that station is on screen (`Spot`),
// for what is drawn about it over the map: its name over its price, or its price at the edge of the map when the
// map does not show it.
//
// Kept apart from the screen's state (useScreen): it changes with every move of the mouse, and only the few things
// that light up listen to it.
import { useSyncExternalStore } from 'react'

export interface Pointed {
  id: string
  /** where the mouse is: that side does not answer itself, the other one does */
  from: 'column' | 'map'
}

/** Where the station pointed at is on the map, in px from the top left corner of the map. */
export interface Spot extends Pointed {
  /**
   * Pointed at on the map: the middle of the top edge of its price. From the column: the station itself, or when
   * the map does not show it (`outside`), the nearest spot of the edge of what the map shows.
   */
  x: number
  y: number
  /** pointed at on the map: the bottom edge of its price, for what has no room above it */
  under?: number
  outside: boolean
  /** which way the station is from that spot, in degrees clockwise from the right */
  towards: number
}

function kept<T>(same: (a: T, b: T) => boolean) {
  let value: T | null = null
  const heard = new Set<() => void>()
  return {
    get: () => value,
    set(next: T | null) {
      if (next === value || (next && value && same(next, value))) return
      value = next
      for (const hear of heard) hear()
    },
    subscribe(hear: () => void) {
      heard.add(hear)
      return () => void heard.delete(hear)
    },
  }
}

export const pointed = kept<Pointed>((a, b) => a.id === b.id && a.from === b.from)
export const spot = kept<Spot>(
  (a, b) => a.id === b.id && a.from === b.from && a.x === b.x && a.y === b.y && a.outside === b.outside,
)

export const usePointed = () => useSyncExternalStore(pointed.subscribe, pointed.get)
export const useSpot = () => useSyncExternalStore(spot.subscribe, spot.get)
