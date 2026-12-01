// The main screen's state, wired to the browser: the device's position, what is remembered between visits, the Escape key.
// The rules themselves are in screen.ts and in domain/looking.ts.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Choices } from '../domain/looking'
import { show } from '../domain/looking'
import { devicePosition } from '../data/position'
import type { Place } from '../domain/places'
import type { Station } from '../domain/station'
import { keep, recall } from './kept'
import type { Screen, Sheet } from './screen'
import * as on from './screen'

/** Where the person chose to look, for the next visit. A position is asked again from the device each time. */
type Remembered = { at: 'position' } | { at: 'place'; place: Place }
const KEY = 'jauge.start'

function remembered(): Remembered | null {
  const saved = recall<Partial<Remembered>>(KEY)
  if (saved?.at === 'position') return { at: 'position' }
  if (saved?.at === 'place' && saved.place?.bounds?.length === 4) return { at: 'place', place: saved.place }
  return null
}

const NOTICE_MS = 4000

export function useScreen(stations: Station[], choices: Choices) {
  const [returning] = useState(remembered)
  const [screen, setScreen] = useState<Screen>(() =>
    on.firstScreen(returning?.at === 'place' ? { ...returning, startId: null } : { at: 'nowhere' }, returning == null),
  )
  // a returning visitor who was looking around their position: the device is asked again at once
  const [locating, setLocating] = useState(returning?.at === 'position')
  const [notice, setNotice] = useState<string | null>(null)

  const shown = useMemo(() => show(stations, screen.looking, choices), [stations, screen.looking, choices])
  const front = on.frontCard(shown, screen.selectedId)

  const openSheet = (sheet: Sheet | null) => setScreen((s) => ({ ...s, sheet }))

  /** Asks the device where the person is. When it cannot say, the place search opens: the app never guesses. */
  const askDevice = useCallback(() => {
    devicePosition()
      .then(
        (position) => {
          keep(KEY, { at: 'position' } satisfies Remembered)
          setScreen(on.lookAt({ at: 'position', position, referenceId: null }))
        },
        (why: string) => {
          setNotice(why)
          setScreen((s) => ({ ...s, sheet: 'place' }))
        },
      )
      .finally(() => setLocating(false))
  }, [])
  const locate = () => {
    setLocating(true)
    askDevice()
  }
  useEffect(() => {
    if (returning?.at === 'position') askDevice()
  }, [returning, askDevice])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScreen(on.closeTopLayer)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const lookAtPlace = (place: Place) => {
    keep(KEY, { at: 'place', place } satisfies Remembered)
    setScreen(on.lookAt({ at: 'place', place, startId: null }))
  }

  return {
    screen,
    shown,
    /** index of the card in front, -1 when there are no cards */
    front,
    locating,
    notice,
    actions: {
      locate,
      lookAtPlace,
      /** "Chercher ici" */
      searchHere: () => {
        if (screen.away) lookAtPlace(screen.away)
      },
      wander: (away: Place | null) => setScreen((s) => on.wander(s, away)),
      pick: (id: string) => setScreen((s) => on.pick(s, shown, id)),
      select: (id: string | null) => setScreen((s) => on.select(s, id)),
      backToBest: () => {
        if (shown.kind === 'ranking') setScreen((s) => on.select(s, shown.best.station.id))
      },
      makeReference: (id: string) => setScreen((s) => on.makeReference(s, id)),
      dropReference: () => setScreen(on.dropReference),
      unfold: () => setScreen(on.unfold),
      fold: () => setScreen(on.fold),
      setListOpen: (listOpen: boolean) => setScreen((s) => ({ ...s, listOpen })),
      openSheet,
      closeSheet: () => openSheet(null),
    },
  }
}

export type Actions = ReturnType<typeof useScreen>['actions']
