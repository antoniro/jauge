// What is on the main screen besides the data: where the person is looking, which card is in front,
// and what is open over the map. Each function below is one thing that can happen; none of them touches
// the browser, so the rules can be tested on their own. Rules: docs/design/behaviour.md.
import type { Looking, Shown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import type { Place } from '../domain/places'
import { townAround } from '../domain/places'
import type { Around } from '../domain/ranking'
import { straightKm, tooFarToDriveFor } from '../domain/ranking'
import type { Fuel, Point, Station } from '../domain/station'

/** 'report' is the price report of the station whose card was in front when it opened (`reportedId`). */
export type Sheet = 'place' | 'settings' | 'report'

export interface Screen {
  looking: Looking
  /** the station whose card is in front; null = the first card (a picked reference, else the best fill-up) */
  selectedId: string | null
  /** the card in front shows its details */
  unfolded: boolean
  /** phone: the list covers the map */
  listOpen: boolean
  sheet: Sheet | null
  /** the station the price report is about */
  reportedId: string | null
  /** first visit: the screen that says what Jauge does and asks where to look */
  welcome: boolean
  /** the person moved the map away from their starting point: where "Chercher ici" would look */
  away: Place | null
}

export const firstScreen = (looking: Looking, welcome: boolean): Screen => ({
  looking,
  selectedId: null,
  unfolded: false,
  listOpen: false,
  sheet: null,
  reportedId: null,
  welcome,
  away: null,
})

/** Start looking somewhere else: everything about the previous spot is forgotten, and whatever was open closes. */
export const lookAt = (looking: Looking): Screen => firstScreen(looking, false)

/**
 * Under this, a new position from the device is ignored. Positions given without GPS wobble by tens of metres
 * while standing still; 150 m of driving changes a detour by about 4 cents and a distance by 0,1 or 0,2 km, so
 * below it the list would only jitter.
 */
export const MOVED_ENOUGH_KM = 0.15

/**
 * The device reports where the person is now. Once they have moved enough, distances and savings start from
 * there; the reference they picked, the card in front and whatever is open stay as they were. A picked reference
 * they have now driven too far from is dropped by the ranking itself (`forgetIgnoredPick`), once the road distances
 * from there are in: driving back toward it does not bring it back.
 */
export function move(screen: Screen, position: Point): Screen {
  const { looking } = screen
  if (looking.at !== 'position' || straightKm(looking.position, position) < MOVED_ENOUGH_KM) return screen
  return { ...screen, looking: { ...looking, position } }
}

/**
 * A reference the person picked is kept only while what is shown uses it. Ignored by the ranking for any reason
 * (the radius made smaller, a fuel it does not sell, a price it lost, the person driving away), or with no ranking
 * at all (a fuel no station sells), it is forgotten: what is on screen then stays, and putting the radius or the
 * fuel back does not bring the pick back without a word.
 */
export function forgetIgnoredPick(screen: Screen, shown: Shown): Screen {
  const { looking } = screen
  if (looking.at !== 'position' || looking.referenceId == null) return screen
  if (shown.kind === 'ranking' && shown.referencePicked) return screen
  return { ...screen, looking: { ...looking, referenceId: null } }
}

/**
 * A picked reference with no price for the fuel chosen (one it does not sell, or new prices without it) is forgotten
 * at once, before the ranking is final: no road distance can bring it back, and switching back to its fuel then
 * does not bring it back without a word. Only a pick that may be too far to drive for waits for the road distances.
 */
export function forgetUnpricedPick(screen: Screen, stations: Station[], fuel: Fuel): Screen {
  const { looking } = screen
  if (looking.at !== 'position' || looking.referenceId == null || stations.length === 0) return screen
  if (stations.find((s) => s.id === looking.referenceId)?.prices[fuel] != null) return screen
  return { ...letGoInFront(screen), looking: { ...looking, referenceId: null } }
}

/**
 * A starting point in a place that is no longer among the stations at all (Costco stations left out, or new prices
 * without it) is forgotten: the place goes back to its overview, and the station coming back does not start from it
 * again without a word. One that only lacks the fuel chosen is kept: going back to its fuel starts from it again.
 */
export function forgetMissingStart(screen: Screen, stations: Station[]): Screen {
  const { looking } = screen
  if (looking.at !== 'place' || looking.startId == null || stations.length === 0) return screen
  if (stations.some((s) => s.id === looking.startId)) return screen
  // as the × on "Ta référence" does, but what is open over the screen (the settings) stays open
  return { ...screen, looking: { ...looking, startId: null }, selectedId: null, unfolded: false }
}

/**
 * The station forgotten was the one in front when nothing else is selected (the picked reference, the starting
 * point): an open card folds rather than silently become another station's.
 */
const letGoInFront = (screen: Screen): Screen => (screen.selectedId == null ? { ...screen, unfolded: false } : screen)

/**
 * A selected station that lost its price for the fuel chosen (new prices without it) is let go at once, and its card
 * folds, before the ranking is final: its card is gone, and when the price comes back it does not take the front
 * again without a word. Only a selection a ranking may push past the limit waits for the road distances.
 */
export function forgetUnpricedSelection(screen: Screen, stations: Station[], fuel: Fuel): Screen {
  const { selectedId } = screen
  if (selectedId == null || stations.length === 0) return screen
  if (stations.find((s) => s.id === selectedId)?.prices[fuel] != null) return screen
  return { ...screen, selectedId: null, unfolded: false }
}

/**
 * A selected station whose card is no longer shown (a smaller radius put it past the limit, it lost its price, or
 * nothing is ranked any more) is let go, and its card folds: the card that was open does not silently become
 * another station's, and putting the setting back does not bring it back. In the overview of a place, where a wide
 * screen lets any listed station be looked at, it is kept while the station is listed.
 */
export function forgetHiddenSelection(screen: Screen, shown: Shown): Screen {
  const { selectedId } = screen
  if (selectedId == null) return screen
  if (shown.kind === 'ranking' && shown.cards.some((ranked) => ranked.station.id === selectedId)) return screen
  if (shown.kind === 'overview' && shown.stations.some((station) => station.id === selectedId)) return screen
  return { ...screen, selectedId: null, unfolded: false }
}

/**
 * The device answered "Ma position". Asked again while already looking around the position, only the position
 * changes (the picked reference stays, unless the ranking finds it now too far); otherwise the person starts
 * looking around it.
 */
export function locate(screen: Screen, position: Point): Screen {
  const { looking } = screen
  if (looking.at !== 'position') return lookAt({ at: 'position', position, referenceId: null })
  return { ...screen, looking: { ...looking, position }, sheet: null }
}

/**
 * The person took back the permission to use their position while the app was following it: nothing is calculated
 * from where they were any more, and the place search opens, as when the device refuses at first.
 */
export const positionRefused = (screen: Screen): Screen =>
  screen.looking.at === 'position' ? { ...lookAt({ at: 'nowhere' }), sheet: 'place' } : screen

/**
 * The device could not say where the person is when they asked: the place search opens. If it refused because
 * the permission was taken back while the app was following the position, that position is dropped too, even
 * when the follower has not noticed yet.
 */
export const notLocated = (screen: Screen, refused: boolean): Screen =>
  refused && screen.looking.at === 'position' ? positionRefused(screen) : { ...screen, sheet: 'place' }

/** The map says where "Chercher ici" would look (null when the starting point is back in view). */
export function wander(screen: Screen, away: Place | null): Screen {
  const same = screen.away?.name === away?.name && screen.away?.lat === away?.lat && screen.away?.lon === away?.lon
  return same ? screen : { ...screen, away }
}

/** Which card is in front: the selected station's, or the first one. -1 when there are no cards. */
export function frontCard(shown: Shown, selectedId: string | null): number {
  if (shown.kind !== 'ranking') return -1
  return Math.max(
    0,
    shown.cards.findIndex((ranked) => ranked.station.id === selectedId),
  )
}

export const select = (screen: Screen, id: string | null): Screen => ({ ...screen, selectedId: id })

/**
 * The station the screen is about: the one whose card is in front, or, in the overview of a place, the one the
 * person selected there (the cheapest until they do). Null when nothing is listed.
 */
export function activeStation(shown: Shown, selectedId: string | null): string | null {
  if (shown.kind === 'ranking') return shown.cards[frontCard(shown, selectedId)]?.station.id ?? null
  if (shown.kind !== 'overview') return null
  return (shown.stations.find((station) => station.id === selectedId) ?? shown.stations[0])?.id ?? null
}

/**
 * Wide screens: a station is looked at (a click on its card, its row or its price on the map, or the arrow keys).
 * It becomes the selected one, and that is all: the reference and the starting point stay. Details that were open
 * on another station (`activeId`, the one selected until now) close.
 */
export const inspect = (screen: Screen, id: string, activeId: string | null): Screen => ({
  ...screen,
  selectedId: id,
  unfolded: screen.unfolded && id === activeId,
})

/**
 * Wide screens: the details of a station open, on purpose (its round chevron button, or Enter), and it becomes the
 * selected one; open already, they close.
 */
export const toggleDetails = (screen: Screen, id: string, activeId: string | null): Screen =>
  screen.unfolded && id === activeId ? fold(screen) : { ...screen, selectedId: id, unfolded: true }

/**
 * A station was tapped, on the map or in the list. One that has a card comes forward.
 * Any other becomes the reference (and in a place chosen by hand, the starting point). Starting from a station
 * of an overview closes the details open there (a wide screen): they were about the overview's row, and while
 * the ranking is on its way they would open on another row.
 */
export function pick(screen: Screen, shown: Shown, id: string, around: Around): Screen {
  if (shown.kind === 'nothing') return screen
  const closed = { ...screen, listOpen: false, unfolded: screen.unfolded && shown.kind !== 'overview' }
  const hasCard = shown.kind === 'ranking' && shown.cards.some((ranked) => ranked.station.id === id)
  return hasCard ? select(closed, id) : makeReference(closed, id, around)
}

/**
 * In a place chosen by hand the reference is the starting point, so this moves both. With a position, only the
 * reference; but a station too far to drive for (more than 50 km away, or in the countryside more than the closest
 * station plus the search radius) is not where the person would go anyway: it becomes the starting point in its
 * town, as if they had chosen that town by hand (the next visit still asks for the position).
 */
export function makeReference(screen: Screen, id: string, around: Around): Screen {
  const { looking } = screen
  if (looking.at === 'nowhere') return screen
  if (looking.at === 'place') return { ...screen, looking: { ...looking, startId: id }, selectedId: null }
  const station = around.stations.find((s) => s.id === id)
  if (station && tooFarToDriveFor(looking.position, station, around)) return startFrom(screen, id, around)
  return { ...screen, looking: { ...looking, referenceId: id }, selectedId: null }
}

/**
 * "Partir d'ici": distances and savings start from this station, as if the person stood there; it is the reference
 * too. Around a position, its town becomes the place looked at, as for a station too far to drive for: the person
 * passes this station anyway, so the driving to closer ones is not saved. In a place it is the tap that starts.
 */
export function startFrom(screen: Screen, id: string, around: Around): Screen {
  const { looking } = screen
  if (looking.at === 'place') return { ...screen, looking: { ...looking, startId: id }, selectedId: null }
  const station = around.stations.find((s) => s.id === id)
  if (looking.at !== 'position' || !station) return screen
  const place = townAround(around.stations, station)
  return { ...screen, looking: { at: 'place', place, startId: id }, selectedId: null, away: null }
}

/**
 * With a position: back to the closest station as reference, staying on the station that was released.
 * In a place chosen by hand: back to its overview.
 */
export function dropReference(screen: Screen): Screen {
  const { looking } = screen
  if (looking.at === 'position') {
    return { ...screen, looking: { ...looking, referenceId: null }, selectedId: looking.referenceId }
  }
  if (looking.at === 'place') return lookAt({ ...looking, startId: null })
  return screen
}

/**
 * The answer for another fuel is its own first card (`firstId`: its best fill-up, or the picked reference), not
 * the station that was in front, nor a report about its price. When a card was open, that first card is held in
 * front like any card being read, so the next position cannot swap it for another.
 */
export const changeFuel = (screen: Screen, firstId: string | null): Screen => ({
  ...screen,
  selectedId: screen.unfolded || screen.sheet === 'report' ? firstId : null,
  sheet: screen.sheet === 'report' ? null : screen.sheet,
})

/**
 * The station whose details or report are being read stays in front: the card in front is remembered, so a new
 * position or new prices cannot swap what is open for another station's.
 */
const reading = (screen: Screen, frontId: string | null): Screen => ({
  ...screen,
  selectedId: frontId ?? screen.selectedId,
})

/** Unfolding always shows the card, so the list steps aside. `frontId` is the station whose card is in front. */
export const unfold = (screen: Screen, frontId: string | null): Screen => ({
  ...reading(screen, frontId),
  unfolded: true,
  listOpen: false,
})

/** Opens a sheet over the map; the price report is about the station whose card is in front (`frontId`). */
export const openSheet = (screen: Screen, sheet: Sheet | null, frontId: string | null): Screen =>
  sheet === 'report' ? { ...reading(screen, frontId), sheet, reportedId: frontId } : { ...screen, sheet }

/** The station a price report is about, and its posted price for the fuel. */
export type Reported = Pick<Ranked, 'station' | 'price'>

/**
 * What the open price report is about: always the station that opened it, whatever is on screen since (another
 * card in front, its card gone, the overview of a place). Null when no report is open, or when new prices took
 * that station, or its price for the fuel, away: then it closes.
 */
export function reported(screen: Screen, stations: Station[], fuel: Fuel): Reported | null {
  if (screen.sheet !== 'report') return null
  const station = stations.find((s) => s.id === screen.reportedId)
  const price = station?.prices[fuel]
  return station && price != null ? { station, price } : null
}
export const fold = (screen: Screen): Screen => ({ ...screen, unfolded: false })

/** Escape closes one thing at a time: the sheet on top, then the unfolded card, then the open list. */
export function closeTopLayer(screen: Screen): Screen {
  if (screen.sheet) return { ...screen, sheet: null }
  if (screen.unfolded) return fold(screen)
  if (screen.listOpen) return { ...screen, listOpen: false }
  return screen
}

/**
 * While a new starting point waits for its road distances (useScreen), the ranking stays on the one before: what the
 * person is looking at now, with the starting point of what was ranked last (`ranked`). From no ranking at all
 * (nowhere), nothing is ranked yet; from a place to the position, the place stays; in a place, its overview stays.
 * Returns `looking` itself when there is nothing to hold: another place, or a position the person left.
 */
export function holding(looking: Looking, ranked: Looking): Looking {
  if (looking.at === 'position' && ranked.at === 'position') return { ...looking, position: ranked.position }
  if (looking.at === 'position') return ranked
  if (looking.at === 'place' && ranked.at === 'place' && ranked.place === looking.place)
    return { ...looking, startId: ranked.startId }
  return looking
}
