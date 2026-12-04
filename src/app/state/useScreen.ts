// The main screen's state, wired to the browser: the device's position, what is remembered between visits, the Escape key.
// The rules themselves are in screen.ts and in domain/looking.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REFUSED, devicePosition, followDevicePosition } from '../data/position'
import type { Choices, Looking } from '../domain/looking'
import { show, startOf } from '../domain/looking'
import type { Place } from '../domain/places'
import type { Fuel, Point, Station } from '../domain/station'
import { keep, recall } from './kept'
import type { Screen, Sheet } from './screen'
import * as screens from './screen'
import { useRoadDistances } from './useRoadDistances'

/** Where the person chose to look, for the next visit. A position is asked again from the device each time. */
type Remembered = { at: 'position' } | { at: 'place'; place: Place }
const KEY = 'jauge.start'

function remembered(): Remembered | null {
  const saved = recall<Partial<Remembered>>(KEY)
  if (saved?.at === 'position') return { at: 'position' }
  if (saved?.at === 'place' && saved.place?.bounds?.length === 4) return { at: 'place', place: saved.place }
  return null
}

/**
 * Something the person asked of the map; `count` tells one request from the next.
 *   'frame'  show what is in front: the starting point and the selected station, or the place. A station selected,
 *            the card in front tapped, a place or "Ma position" chosen, the button back to their position.
 *   'widen'  what the map was showing was let go (a reference released): step back where the map is, without
 *            moving across.
 */
export interface MapRequest {
  count: number
  how: 'frame' | 'widen'
}

/** Long enough to read a two-line message. */
const NOTICE_MS = 6000
/** How long a new ranking waits for its road distances before it shows with estimates (docs/design/behaviour.md). */
export const WAIT_FOR_ROADS_MS = 500

/** In an overview, the tiles are fetched this far around the middle of the place, in km (when no radius is set). */
const OVERVIEW_KM = 10

const keyOf = (p: Point | null) => (p ? `${p.lat},${p.lon}` : null)

export function useScreen(stations: Station[], choices: Choices) {
  const [returning] = useState(remembered)
  const [screen, setScreen] = useState<Screen>(() =>
    screens.firstScreen(
      returning?.at === 'place' ? { ...returning, startId: null } : { at: 'nowhere' },
      returning == null,
    ),
  )
  // a returning visitor who was looking around their position: the device is asked again at once
  const [locating, setLocating] = useState(returning?.at === 'position')
  const [notice, setNotice] = useState<string | null>(null)
  /** Counts what the person asked for. A position that arrives after they asked for something else is dropped. */
  const asked = useRef(0)
  /** What decides how far a reference can be (ranking.ts), as it is now: for a position the device reports later. */
  const { fuel, radiusKm } = choices

  // Road distances from the starting point; in an overview, from the middle of the place, so that the tiles are
  // there when a station is tapped.
  const start = startOf(stations, screen.looking, fuel)
  // as far as the stations compared reach: with the estimates at first, then as far as the ranking shown reaches
  // (road distances can widen it, a reference picked far away stretches it)
  const estimatedKm = useMemo(() => {
    const estimated = show(stations, screen.looking, choices)
    return estimated.kind === 'ranking' ? estimated.radiusKm : (radiusKm ?? OVERVIEW_KM)
  }, [stations, screen.looking, choices, radiusKm])
  const [stretchKm, setStretchKm] = useState(0)
  const { roads, measuring, unavailable } = useRoadDistances(
    start ?? (screen.looking.at === 'place' ? screen.looking.place : null),
    stations,
    Math.max(estimatedKm, stretchKm),
  )
  /** the road distances from `p` are in, for every station asked for now */
  const measuredFrom = (p: Point | null) => p != null && !measuring && roads != null && keyOf(roads.from) === keyOf(p)

  // A new starting point waits for its road distances, up to WAIT_FOR_ROADS_MS: meanwhile the ranking stays as it
  // was. Past that it shows with estimates, and the distances come in when they arrive.
  const startKey = keyOf(start)
  const [rankedFrom, setRankedFrom] = useState<{ key: string | null; looking: Looking }>(() => ({
    key: startKey,
    looking: screen.looking,
  }))
  const [waited, setWaited] = useState<string | null>(null)
  // the wait starts once there is something to rank: the prices may arrive after the position
  const canRank = stations.length > 0
  const ready = start == null || unavailable || (canRank && (measuredFrom(start) || waited === startKey))
  let ranked = screen.looking
  if (rankedFrom.key !== startKey) {
    const held = screens.holding(screen.looking, rankedFrom.looking)
    if (ready || held === screen.looking) setRankedFrom({ key: startKey, looking: screen.looking })
    else ranked = held
  }
  const held = ranked !== screen.looking
  useEffect(() => {
    if (!held || !canRank) return
    const timer = setTimeout(() => setWaited(startKey), WAIT_FOR_ROADS_MS)
    return () => clearTimeout(timer)
  }, [held, canRank, startKey])

  const shown = useMemo(
    () => show(stations, ranked, choices, screen.selectedId, roads),
    [stations, ranked, choices, screen.selectedId, roads],
  )
  // the area compared reaches past what was measured (a reference picked far away): measure that far
  if (shown.kind === 'ranking' && shown.radiusKm !== stretchKm) setStretchKm(shown.radiusKm)
  // a picked reference the ranking ignores is forgotten at once, and so is a selected station that lost its card
  // (React redraws before anything is shown)
  const settled = screens.forgetHiddenSelection(screens.forgetIgnoredPick(screen, shown), shown)
  if (settled !== screen) setScreen(settled)
  const around = useMemo(() => ({ stations, fuel, radiusKm, roads }), [stations, fuel, radiusKm, roads])
  const latest = useRef(around)
  useEffect(() => {
    latest.current = around
  }, [around])

  const front = screens.frontCard(shown, screen.selectedId)
  const frontId = shown.kind === 'ranking' ? (shown.cards[front]?.station.id ?? null) : null

  // Road distances that arrive once the estimates are on screen reorder the cards and the list, but never take
  // away the card the person is looking at: the one in front is kept there, as a selected one is.
  const [estimated, setEstimated] = useState<{ key: string | null; frontId: string | null }>({
    key: null,
    frontId: null,
  })
  if (!held && shown.kind === 'ranking' && !measuredFrom(start)) {
    if (estimated.key !== startKey || estimated.frontId !== frontId) setEstimated({ key: startKey, frontId })
  } else if (estimated.key != null) {
    if (estimated.key === startKey && measuredFrom(start) && screen.selectedId == null && estimated.frontId)
      setScreen({ ...screen, selectedId: estimated.frontId })
    setEstimated({ key: null, frontId: null })
  }
  /**
   * What the person last asked of the map. The map moves on a new request, and at no other time: not when they
   * drive on, not with new prices, not when the litres, the fuel or a setting change what is in front.
   */
  const [mapAsked, setMapAsked] = useState<MapRequest>({ count: 0, how: 'frame' })
  const askMap = (how: MapRequest['how']) => setMapAsked(({ count }) => ({ count: count + 1, how }))
  const showOnMap = () => askMap('frame')

  const openSheet = (sheet: Sheet | null) => setScreen((s) => screens.openSheet(s, sheet, frontId))
  const report = screens.reported(screen, stations, choices.fuel)
  // the reported station lost its price for this fuel: there is nothing left to report (React redraws at once)
  if (screen.sheet === 'report' && report == null) setScreen({ ...screen, sheet: null })

  /** Asks the device where the person is. When it cannot say, the place search opens: the app never guesses. */
  const askDevice = useCallback(() => {
    const mine = ++asked.current
    devicePosition().then(
      (position) => {
        if (mine !== asked.current) return
        setLocating(false)
        askMap('frame')
        keep(KEY, { at: 'position' } satisfies Remembered)
        setScreen((s) => screens.locate(s, position, latest.current))
      },
      (why: string) => {
        if (mine !== asked.current) return
        setLocating(false)
        setNotice(why)
        setScreen((s) => screens.notLocated(s, why === REFUSED))
      },
    )
  }, [])
  const locate = () => {
    setLocating(true)
    askDevice()
  }
  useEffect(() => {
    if (returning?.at === 'position') askDevice()
  }, [returning, askDevice])

  // While the app is in view and looking around the position, the position follows the person as they drive.
  // Hidden, the device is not asked: it costs battery, and the screen catches up when it comes back.
  const aroundPosition = screen.looking.at === 'position'
  useEffect(() => {
    if (!aroundPosition) return
    let stop: (() => void) | null = null
    const follow = () => {
      stop?.()
      stop = document.hidden
        ? null
        : followDevicePosition(
            (position) => setScreen((s) => screens.move(s, position, latest.current)),
            (why) => {
              asked.current++
              setLocating(false)
              setNotice(why)
              setScreen(screens.positionRefused)
            },
          )
    }
    follow()
    document.addEventListener('visibilitychange', follow)
    return () => {
      document.removeEventListener('visibilitychange', follow)
      stop?.()
    }
  }, [aroundPosition])

  const lookAtPlace = (place: Place) => {
    asked.current++
    setLocating(false)
    keep(KEY, { at: 'place', place } satisfies Remembered)
    showOnMap()
    setScreen(screens.lookAt({ at: 'place', place, startId: null }))
  }

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScreen(screens.closeTopLayer)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return {
    screen,
    shown,
    /** a new starting point is waiting for its road distances: the map waits too, so it frames the answer */
    held,
    /** index of the card in front, -1 when there are no cards */
    front,
    /** the station the open price report is about */
    report,
    locating,
    notice,
    mapAsked,
    actions: {
      locate,
      /**
       * Shows on the map what is in front, again: the person and the selected station. The button back to my
       * position, and a tap on the card in front. Nothing else changes, and the device is not asked again.
       */
      showOnMap,
      lookAtPlace,
      /** "Chercher ici" */
      searchHere: () => {
        if (screen.away) lookAtPlace(screen.away)
      },
      wander: (away: Place | null) => setScreen((s) => screens.wander(s, away)),
      pick: (id: string) => {
        showOnMap()
        setScreen((s) => screens.pick(s, shown, id, around))
      },
      select: (id: string) => {
        showOnMap()
        setScreen((s) => screens.select(s, id))
      },
      backToBest: () => {
        if (shown.kind !== 'ranking') return
        showOnMap()
        setScreen((s) => screens.select(s, shown.best.station.id))
      },
      makeReference: (id: string) => {
        // a station too far to drive for becomes the starting point in its town: the map goes there. Otherwise
        // the station was already in front, and the map has nothing new to show
        if (screens.makeReference(screen, id, around).looking.at !== screen.looking.at) showOnMap()
        setScreen((s) => screens.makeReference(s, id, around))
      },
      dropReference: () => {
        askMap('widen')
        setScreen(screens.dropReference)
      },
      /** Call with the new fuel as it is chosen. */
      changeFuel: (fuel: Fuel) => {
        const next = show(stations, ranked, { ...choices, fuel }, null, roads)
        setScreen((s) => screens.changeFuel(s, next.kind === 'ranking' ? next.cards[0].station.id : null))
      },
      unfold: () => {
        showOnMap()
        setScreen((s) => screens.unfold(s, frontId))
      },
      fold: () => setScreen(screens.fold),
      setListOpen: (listOpen: boolean) => setScreen((s) => ({ ...s, listOpen })),
      openSheet,
      closeSheet: () => openSheet(null),
    },
  }
}

export type Actions = ReturnType<typeof useScreen>['actions']
