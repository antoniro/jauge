// The tour: a few short pointers over the real screen, shown once (docs/design/behaviour.md, "The tour").
// Which stops show, and when, is decided here; what they say and where they point is in ui/Tour.tsx.
import { useCallback, useEffect, useRef, useState } from 'react'
import { keep, recall } from './kept'

/**
 * A stop of the tour, each about one thing on screen.
 *   'prices'     an overview of a place: tap the station you start from
 *   'reference'  what every station is compared with, and how to take another
 *   'trip'       the place looked at, and "Sur mon trajet" behind it. Someone who took the tour before it was
 *                there is told another way (state/whatsNew.ts)
 *   'fill'       the fuel and the litres
 *   'settings'   the settings, and À propos at their foot
 */
export type Stop = 'prices' | 'reference' | 'trip' | 'fill' | 'settings'
export const STOPS: readonly Stop[] = ['prices', 'reference', 'trip', 'fill', 'settings']

/** What is on screen, as far as the tour is concerned. */
export interface OnScreen {
  /** stations are ranked: there are cards, savings and a reference */
  cards: boolean
  /** a place's overview: its prices, nothing ranked yet */
  overview: boolean
}

/**
 * The stops not seen yet that what is on screen has something to point at, in the order they are told. Each is
 * shown once: in a place chosen by hand the reference's stop waits for the first cards, and the overview's stop waits for
 * the first overview of someone who started from their position.
 */
export function stopsFor(on: OnScreen, seen: readonly Stop[]): Stop[] {
  if (!on.cards && !on.overview) return []
  const there = (stop: Stop) => (stop === 'prices' ? on.overview : stop === 'reference' ? on.cards : true)
  return STOPS.filter((stop) => there(stop) && !seen.includes(stop))
}

const KEY = 'jauge.tour'
/** How long the screen stays settled before the tour starts: what just arrived has finished moving. */
export const SETTLED_MS = 700

function recalled(): Stop[] {
  const kept = recall<unknown>(KEY)
  return Array.isArray(kept) ? kept.filter((stop): stop is Stop => STOPS.includes(stop as Stop)) : []
}

export interface Tour {
  /** the stops of the tour on screen, in order; empty when there is none */
  stops: Stop[]
  /** the stop shown */
  at: number
  next: () => void
  /** "Passer": the whole tour counts as seen, the stops still to come included */
  skip: () => void
  /** "Revoir la visite": every stop is shown again, as what is on screen allows */
  replay: () => void
}

/**
 * The tour, wired to the browser: what was seen is remembered between visits. It starts once the screen has been
 * `settled` for a moment (nothing open, nothing loading) and something on screen has a stop not seen yet; while
 * `busy` says the person is in the middle of something (a menu open), it waits for them.
 */
export function useTour(on: OnScreen, settled: boolean, busy: () => boolean = () => false): Tour {
  const [seen, setSeen] = useState(recalled)
  const [run, setRun] = useState<{ stops: Stop[]; at: number } | null>(null)
  const waiting = run ? [] : stopsFor(on, seen)
  const due = settled && waiting.length > 0
  const key = waiting.join()

  const isBusy = useRef(busy)
  useEffect(() => {
    isBusy.current = busy
  })
  useEffect(() => {
    if (!due) return
    let start = 0
    const wait = () => {
      start = window.setTimeout(
        () => (isBusy.current() ? wait() : setRun({ stops: key.split(',') as Stop[], at: 0 })),
        SETTLED_MS,
      )
    }
    wait()
    return () => clearTimeout(start)
  }, [due, key])

  const see = useCallback((stops: readonly Stop[]) => {
    setSeen((before) => {
      const now = [...new Set([...before, ...stops])]
      keep(KEY, now)
      return now
    })
  }, [])

  /** past a stop, it counts as seen: a tour cut short (the app closed) starts again from the next one */
  const next = useCallback(() => {
    if (!run) return
    see([run.stops[run.at]])
    setRun(run.at + 1 < run.stops.length ? { ...run, at: run.at + 1 } : null)
  }, [run, see])

  const skip = useCallback(() => {
    see(STOPS)
    setRun(null)
  }, [see])

  const replay = useCallback(() => {
    keep(KEY, [])
    setSeen([])
    setRun(null)
  }, [])

  return { stops: run?.stops ?? [], at: run?.at ?? 0, next, skip, replay }
}
