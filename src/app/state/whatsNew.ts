// What is new: something added to Jauge, told once to those who knew it before (docs/design/behaviour.md,
// "What is new"). Someone new hears of it from the tour instead (state/tour.ts), so nobody is told twice.
import { useCallback, useEffect, useState } from 'react'
import { keep, recall } from './kept'

/**
 * Something added to Jauge. Each has a stop of the same name in the tour.
 *   'trip'  "Sur mon trajet": the best stop on the way to a destination
 */
export type Feature = 'trip'
export const FEATURES: readonly Feature[] = ['trip']

const KEY = 'jauge.whatsNew'

/**
 * What counts as announced when the app opens: what was kept; and on the first visit that keeps anything,
 * everything for someone new (the tour shows it all), nothing for someone who used Jauge before.
 */
export function announcedAtFirst(kept: unknown, returning: boolean): Feature[] {
  if (Array.isArray(kept)) return FEATURES.filter((feature) => kept.includes(feature))
  return returning ? [] : [...FEATURES]
}

/**
 * The feature to announce in place of the tour: the tour has nothing left to show but that feature's stop, to
 * someone not told of it yet. That is someone who took the tour before the feature was there.
 */
export function toAnnounce(stops: readonly string[], announced: readonly Feature[]): Feature | null {
  if (stops.length !== 1) return null
  return FEATURES.find((feature) => feature === stops[0] && !announced.includes(feature)) ?? null
}

/** The features a tour of several stops tells of itself: they need no announcement after it. */
export function toldByTour(stops: readonly string[], announced: readonly Feature[]): Feature[] {
  if (stops.length < 2) return []
  return FEATURES.filter((feature) => stops.includes(feature) && !announced.includes(feature))
}

/**
 * Someone who used Jauge before this visit: they chose where to look, or saw the tour. Read as the app opens,
 * before this visit keeps either.
 */
const returning = () => recall('jauge.start') != null || recall('jauge.tour') != null

/**
 * What is new, wired to the browser: what was announced is remembered between visits. Given the stops of the tour
 * on screen, `feature` is the one to announce in their place; `done` says the person has seen it.
 */
export function useWhatsNew(stops: readonly string[]) {
  const [announced, setAnnounced] = useState(() => announcedAtFirst(recall(KEY), returning()))
  useEffect(() => keep(KEY, announced), [announced])

  const told = toldByTour(stops, announced)
  if (told.length > 0) setAnnounced([...announced, ...told])

  const feature = toAnnounce(stops, announced)
  const done = useCallback(() => setAnnounced([...FEATURES]), [])
  return { feature, done }
}
