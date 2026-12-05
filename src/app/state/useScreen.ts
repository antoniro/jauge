// The main screen's state, wired to the browser: the device's position, what is remembered between visits, the Escape key.
// The rules themselves are in screen.ts and in domain/looking.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REFUSED, devicePosition, followDevicePosition } from '../data/position'
import type { Choices, Looking, Shown } from '../domain/looking'
import { reachOf, show, startOf } from '../domain/looking'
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
  const { fuel, radiusKm } = choices

  // Road distances from the starting point; in an overview, from the middle of the place, so that the tiles are
  // there when a station is tapped. As far as the stations compared reach, with the estimates and with the road
  // distances from there once they are in (they can widen it; a reference picked far away stretches it).
  const start = startOf(stations, screen.looking, fuel)
  const startKey = keyOf(start)
  const [measuredKm, setMeasuredKm] = useState(0)
  const { roads, measuring, unavailable } = useRoadDistances(
    start ?? (screen.looking.at === 'place' ? screen.looking.place : null),
    stations,
    measuredKm,
  )
  const ownRoads = start != null && roads != null && keyOf(roads.from) === startKey ? roads : null
  const reachKm = useMemo(
    () =>
      Math.max(
        reachOf(stations, screen.looking, choices),
        ownRoads ? reachOf(stations, screen.looking, choices, ownRoads) : 0,
      ),
    [stations, screen.looking, choices, ownRoads],
  )
  if (reachKm !== measuredKm) setMeasuredKm(reachKm)
  /**
   * the road distances from `p` are in, for every station needed now: also once the area needed grew (Auto widened to
   * 25 km, by the estimates or by the road distances themselves) and the wider question is not asked yet
   */
  const measuredFrom = (p: Point | null) =>
    p != null && !measuring && reachKm <= measuredKm && roads != null && keyOf(roads.from) === keyOf(p)

  // A new starting point waits for its road distances, up to WAIT_FOR_ROADS_MS: meanwhile the ranking stays as it
  // was. Past that it shows with estimates, and the distances come in when they arrive.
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
  } else if (rankedFrom.looking !== screen.looking) {
    // the same starting point, or still none (nowhere, then a place, then another): what is held next is this
    setRankedFrom({ key: startKey, looking: screen.looking })
  }
  const held = ranked !== screen.looking
  useEffect(() => {
    if (!held || !canRank) return
    const timer = setTimeout(() => setWaited(startKey), WAIT_FOR_ROADS_MS)
    return () => clearTimeout(timer)
  }, [held, canRank, startKey])
  /** what is ranked is final: from the starting point itself, with its road distances (or all there will be) */
  const final = !held && (start == null || unavailable || measuredFrom(start))

  // Road distances that arrive once the estimates are on screen reorder the cards and the list, but never take
  // away the card the person is looking at: the one in front then is pinned there, as a selected one would be, until
  // the next starting point or until the person changes what is in front. So do the first of two answers, when that
  // one widens the area (Auto from 10 to 25 km) and the wider one is still to come.
  const [estimated, setEstimated] = useState<{
    key: string | null
    frontId: string | null
    roads: typeof roads
  }>({ key: null, frontId: null, roads: null })
  // The pin lasts while nothing else is selected: unfolding the pinned card, or reporting its price, keeps it. It ends
  // at once when new prices take away the station's price for the fuel: its card is gone, and when the price comes
  // back before the road distances it does not take the front again.
  const [pin, setPin] = useState<{ key: string | null; id: string } | null>(null)
  const priced = (id: string) => stations.find((s) => s.id === id)?.prices[fuel] != null
  const pinned =
    pin != null &&
    pin.key === (held ? rankedFrom.key : startKey) &&
    (screen.selectedId == null || screen.selectedId === pin.id) &&
    priced(pin.id)
  const selectedId = screen.selectedId ?? (pinned ? pin.id : null)

  const shown = useMemo(
    () => show(stations, ranked, choices, selectedId, roads, pinned),
    [stations, ranked, choices, selectedId, roads, pinned],
  )
  const front = screens.frontCard(shown, selectedId)
  const frontId = shown.kind === 'ranking' ? (shown.cards[front]?.station.id ?? null) : null
  // let go once another station is selected, or once the final ranking puts another card in front (the pinned one
  // lost its price, say)
  if (pin && (!pinned || (final && frontId !== pin.id))) setPin(null)
  // the distances that just arrived would take away the card in front (selected or unfolded too): it is pinned
  const pinning =
    estimated.key != null &&
    estimated.key === startKey &&
    estimated.roads !== roads &&
    !pinned &&
    estimated.frontId != null &&
    estimated.frontId !== frontId &&
    priced(estimated.frontId)
  if (pinning) setPin({ key: startKey, id: estimated.frontId! })
  if (!held && shown.kind === 'ranking' && !measuredFrom(start)) {
    // still waiting for (more of) them: the card in front now is the one to keep when they arrive
    const now = pinning ? estimated.frontId : frontId
    if (estimated.key !== startKey || estimated.frontId !== now || estimated.roads !== roads)
      setEstimated({ key: startKey, frontId: now, roads })
  } else if (estimated.key != null) setEstimated({ key: null, frontId: null, roads: null })

  // A picked reference or a selected station without a price for this fuel is forgotten at once. Once the ranking is
  // final: a picked reference the ranking ignores is forgotten, and so is a selected station that lost its card (not
  // one being pinned now: it keeps its card, open or not); a price report about a station that lost its price for
  // this fuel closes. (React redraws before anything is shown.)
  let next = screens.forgetUnpricedSelection(
    screens.forgetMissingStart(screens.forgetUnpricedPick(screen, stations, fuel), stations),
    stations,
    fuel,
  )
  if (final && !pinning) next = screens.forgetHiddenSelection(screens.forgetIgnoredPick(next, shown), shown)
  const report = screens.reported(next, stations, choices.fuel)
  if (next.sheet === 'report' && report == null) next = { ...next, sheet: null }
  if (next !== screen) setScreen(next)
  const around = useMemo(() => ({ stations, fuel, radiusKm, roads }), [stations, fuel, radiusKm, roads])

  /**
   * What the person last asked of the map. The map moves on a new request, and at no other time: not when they
   * drive on, not with new prices, not when the litres, the fuel or a setting change what is in front.
   */
  const [mapAsked, setMapAsked] = useState<MapRequest>({ count: 0, how: 'frame' })
  const askMap = (how: MapRequest['how']) => setMapAsked(({ count }) => ({ count: count + 1, how }))
  const showOnMap = () => askMap('frame')

  /** the station the screen is about: the card in front, or the station looked at in the overview of a place */
  const activeId = screens.activeStation(shown, selectedId)
  const openSheet = (sheet: Sheet | null) => setScreen((s) => screens.openSheet(s, sheet, activeId))

  /** Asks the device where the person is. When it cannot say, the place search opens: the app never guesses. */
  const askDevice = useCallback(() => {
    const mine = ++asked.current
    devicePosition().then(
      (position) => {
        if (mine !== asked.current) return
        setLocating(false)
        askMap('frame')
        keep(KEY, { at: 'position' } satisfies Remembered)
        setScreen((s) => screens.locate(s, position))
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
            (position) => setScreen((s) => screens.move(s, position)),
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
    /** the station the screen is about: the one in front, or the one looked at in the overview of a place */
    activeId,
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
        // the pinned card tapped stays pinned: it is the one selected
        setPin((now) => (now?.id === id ? now : null))
        setScreen((s) => screens.pick(s, shown, id, around))
      },
      select: (id: string) => {
        showOnMap()
        setScreen((s) => screens.select(s, id))
      },
      /**
       * Wide screens: a station is looked at (a click on its card, its row or its price on the map, the arrow
       * keys). It becomes the selected one and the map goes to it, also when it was selected already; details open
       * on another station close. The reference stays: any listed station can be looked at this way. A station that
       * is not listed and would get no card (too far to be compared from here, or outside the overview) is picked
       * instead, as on a phone (`pick`).
       */
      inspect: (id: string) => {
        if (shown.kind === 'nothing') return
        const selectable = (now: Shown) =>
          now.kind === 'overview'
            ? now.stations.some((station) => station.id === id)
            : now.kind === 'ranking' && now.cards.some((ranked) => ranked.station.id === id)
        const listed = selectable(shown) || selectable(show(stations, ranked, choices, id, roads))
        showOnMap()
        setPin((now) => (now?.id === id ? now : null))
        setScreen((s) => (listed ? screens.inspect(s, id, activeId) : screens.pick(s, shown, id, around)))
      },
      /**
       * Wide screens: a station's details open on purpose (its round chevron button, or Enter), or close when they
       * are open. Opening them selects the station: the map goes to it then, and at no other time.
       */
      toggleDetails: (id: string) => {
        if (id !== activeId) showOnMap()
        setPin((now) => (now?.id === id ? now : null))
        setScreen((s) => screens.toggleDetails(s, id, activeId))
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
        setPin(null)
        setScreen((s) => screens.makeReference(s, id, around))
      },
      /** "Partir d'ici": the station becomes the starting point; around a position, in its town (screens.startFrom) */
      startFrom: (id: string) => {
        showOnMap()
        setPin(null)
        // the card folds: the map moving and the place chip naming the town say what happened
        setScreen((s) => screens.fold(screens.startFrom(s, id, around)))
      },
      dropReference: () => {
        askMap('widen')
        setScreen(screens.dropReference)
      },
      /** Call with the new fuel as it is chosen. */
      changeFuel: (fuel: Fuel) => {
        const after = show(stations, ranked, { ...choices, fuel }, null, roads)
        setPin(null)
        setScreen((s) => screens.changeFuel(s, after.kind === 'ranking' ? after.cards[0].station.id : null))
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
