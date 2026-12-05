// How far the map has come on first opening, for the gauge shown while it loads (ui/MapLoader). The map says what
// it has (PriceMap), the screen says whether it still waits for something of its own (MainScreen), and the gauge
// listens. Kept apart from the map: the gauge is on screen before the map's code has even arrived.
import { useSyncExternalStore } from 'react'

/** What the map has, in the order it comes: its code, its style, its first tiles drawn, the prices on it. */
export type Step = 'code' | 'style' | 'base' | 'prices'

/** Where the needle stands for each step, from E (0) to F (1): the slow parts get the most room. */
const NEEDLE: Record<Step, number> = { code: 0.24, style: 0.44, base: 0.68, prices: 0.84 }

/** A map that still has nothing to show this long after the page opened gives way anyway: never a gauge forever. */
const AT_MOST_MS = 12_000
/** Once its base is drawn, the map waits this long at most for the screen to settle (a position slow to come). */
const SETTLE_AT_MOST_MS = 5_000

export interface Loading {
  /** from E (0) to F (1) */
  needle: number
  /** everything is there: the gauge gives way to the map */
  ready: boolean
  /**
   * the map shows, or has started fading in: the stations come in with it (MainScreen). They wait for it while the
   * gauge is up, and only then: the prices and the ranking are often there first.
   */
  shown: boolean
}

let state: Loading = { needle: 0.06, ready: false, shown: false }
const steps = new Set<Step>()
/** the screen waits for something of its own: prices, a position, road distances */
let settling = true
/** the map has nothing left to load or to move */
let idle = false
let check = 0
const heard = new Set<() => void>()

function tell(next: Loading) {
  if (next.needle === state.needle && next.ready === state.ready && next.shown === state.shown) return
  state = next
  for (const hear of heard) hear()
}

function finish() {
  if (!state.ready) tell({ ...state, needle: 1, ready: true })
}

/** Ready once the map has its prices drawn, the screen is settled and the map has nothing left to load. */
function look() {
  if (state.ready) return
  cancelAnimationFrame(check)
  if (!steps.has('base') || !steps.has('prices') || settling || !idle) return
  // a frame later: whatever the screen settled on may still move the camera (a new request), and so load again
  check = requestAnimationFrame(() => requestAnimationFrame(() => idle && !settling && finish()))
}

if (typeof window !== 'undefined') setTimeout(finish, AT_MOST_MS)

export const mapLoading = {
  /** The map got that far. */
  reached(step: Step) {
    if (state.ready || steps.has(step)) return
    steps.add(step)
    if (step === 'base') setTimeout(finish, SETTLE_AT_MOST_MS)
    tell({ ...state, needle: Math.max(state.needle, NEEDLE[step]) })
    look()
  },
  /** The map has nothing left to load or move, or it has again. */
  idle(now: boolean) {
    idle = now
    look()
  },
  /** The gauge has started giving way: the map shows. */
  shown() {
    if (!state.shown) tell({ ...state, shown: true })
  },
  /** The screen still waits for something of its own, or no longer does. */
  settling(now: boolean) {
    settling = now
    look()
  },
  get: () => state,
  subscribe(hear: () => void) {
    heard.add(hear)
    return () => heard.delete(hear)
  },
}

export const useMapLoading = () => useSyncExternalStore(mapLoading.subscribe, mapLoading.get)
