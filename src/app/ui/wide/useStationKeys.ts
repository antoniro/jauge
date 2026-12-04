// Wide screens: the keyboard on the stations. The arrows (also Page Up, Page Down, Home, End) go from station to
// station, Enter opens the selected station's details or closes them, "/" asks where to look. On a row or a card
// itself, Enter and Space are that row's and that card's own; Escape is the screen's (useScreen).
import { useEffect, useLayoutEffect, useRef } from 'react'
import { clamp } from '../clamp'
import { WIDE } from '../layout'

interface Keys {
  /** the stations the arrows walk through, in the order the column shows them */
  ids: string[]
  activeId: string | null
  /** the arrows reached a station: it becomes the selected one */
  onStation: (id: string) => void
  onDetails: (id: string) => void
  onPlace: () => void
}

/** Where the keys are somebody else's: a field, a group of choices, anything that opened over the map. */
const TAKEN = 'input, textarea, select, [role="radio"], [role="dialog"]'
/** A station of the column, whatever in it has the keyboard: its row, its round button, its open details; a card. */
const STATION = '[data-row], .station-card[data-column]'

export function useStationKeys(keys: Keys) {
  const now = useRef(keys)
  // as soon as the screen changes, before the next key: a key pressed right then is about what is on screen
  useLayoutEffect(() => {
    now.current = keys
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { ids, activeId, onStation, onDetails, onPlace } = now.current
      const target = e.target as HTMLElement
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || target.closest(TAKEN)) return
      if (e.key === '/') {
        e.preventDefault()
        return onPlace()
      }
      if (e.key === 'Enter') {
        // on a button or a link, Enter is theirs; anywhere else it is about the selected station
        if (!activeId || target.closest('button, a')) return
        e.preventDefault()
        return onDetails(activeId)
      }
      const at = activeId ? ids.indexOf(activeId) : -1
      const page = Math.max(1, Math.floor((innerHeight - 2 * WIDE.edge - WIDE.head - WIDE.foot) / WIDE.row) - 1)
      const to: Record<string, number> = {
        ArrowDown: at + 1,
        ArrowUp: at - 1,
        PageDown: at + page,
        PageUp: at - page,
        Home: 0,
        End: ids.length - 1,
      }
      if (!(e.key in to) || !ids.length) return
      e.preventDefault()
      const next = ids[at < 0 ? 0 : clamp(to[e.key], 0, ids.length - 1)]
      if (next === activeId) return
      onStation(next)
      // the keyboard goes with the selection: its ring stays on the station being read
      const from = target.closest(STATION)
      if (!from) return
      const kind = from.matches('[data-row]') ? `.list-row[data-id="${CSS.escape(next)}"]` : null
      const there = document.querySelector<HTMLElement>(
        kind ?? `[data-slot="${CSS.escape(next)}"] > .station-card[data-column]`,
      )
      there?.focus({ preventScroll: true })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
}
