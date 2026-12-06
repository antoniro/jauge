// Where the person is looking, and what the screen shows there. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
//
// A place chosen by hand is never treated as a position (docs/adr/0004): it first gives an overview, and the
// station the person taps there becomes both the starting point and the reference.
import type { CityHighway, ConsumptionMode } from './fuel'
import type { Place } from './places'
import { around } from './places'
import type { DetourCounted, Ranked, Ranking, RoadDistances } from './ranking'
import { areaKm, rank } from './ranking'
import type { Fuel, Point, Station } from './station'

export type Looking =
  | { at: 'nowhere' }
  /** Around the person's own position, as given by their device. The reference is the closest station unless they picked one. */
  | { at: 'position'; position: Point; referenceId: string | null }
  /** At a place chosen by hand. Until a station is tapped there, there is no starting point. */
  | { at: 'place'; place: Place; startId: string | null }

/** What the person set for every comparison. */
export interface Choices {
  fuel: Fuel
  fillLitres: number
  /** litres per 100 km, on average */
  consumption: number
  /** which one counts: the average, or the town and highway pair */
  consumptionMode: ConsumptionMode
  /** litres per 100 km in town and on the highway, kept even while the average counts; null until first given */
  consumptionSplit: CityHighway | null
  /** null = automatic */
  radiusKm: number | null
  /** the extra driving to a station counts there and back, or one way */
  detourCounted: DetourCounted
}

/** Stations ranked by real savings from a starting point. */
export interface RankingShown extends Ranking {
  kind: 'ranking'
  /** the starting point: the person's position, or the station they tapped in a place */
  start: Point
  /** the reference is one the person picked, not the closest station by default */
  referencePicked: boolean
  /** distances start from the person's own position, not from a station they chose to start from */
  fromPosition: boolean
  /** the best fill-up: the first of the list */
  best: Ranked
  /** the stations that get a card, in the order of the cards */
  cards: Ranked[]
}

export type Shown =
  | { kind: 'nothing' }
  /** A place before a starting point is picked: its stations by posted price. Nothing is ranked by real savings. */
  | { kind: 'overview'; place: Place; stations: Station[] }
  | RankingShown

/** How many of the best stations get a card, and a solid sign on the map. */
const CARD_COUNT = 12
const OVERVIEW_KM = 10

const NOTHING: Shown = { kind: 'nothing' }

/**
 * What the screen shows. `selectedId` is the station whose card is in front: one without a card (a reference
 * that was just released, ranked low or beyond the area) keeps its card, compared with the reference, until
 * another station is selected.
 */
/**
 * Where distances start from, for this fuel: the person's position, or the station they tapped in a place when it
 * sells the fuel. Null for an overview, or nowhere.
 */
export function startOf(stations: Station[], looking: Looking, fuel: Fuel): Point | null {
  if (looking.at === 'position') return looking.position
  if (looking.at !== 'place') return null
  const station = stations.find((s) => s.id === looking.startId)
  return station?.prices[fuel] == null ? null : station
}

/** The starting point and the reference to rank from; null when there is nothing to rank. */
function rankedFrom(stations: Station[], looking: Looking, fuel: Fuel) {
  if (looking.at === 'position') return { start: looking.position, referenceId: looking.referenceId }
  const start = startOf(stations, looking, fuel)
  return start && looking.at === 'place' ? { start, referenceId: looking.startId } : null
}

/**
 * `roads` are the road distances measured last: they count only if they were measured from the starting point
 * (ranking.ts); otherwise distances are estimated. `pinned`: the selected station keeps its card even past the
 * limit of a reference (the card in front when road distances arrived, useScreen).
 */
export function show(
  stations: Station[],
  looking: Looking,
  choices: Choices,
  selectedId: string | null = null,
  roads: RoadDistances | null = null,
  pinned = false,
): Shown {
  if (looking.at === 'nowhere' || !stations.length) return NOTHING
  const from = rankedFrom(stations, looking, choices.fuel)
  if (!from) {
    // a place with no starting point yet, or one that does not sell this fuel
    const reachKm = choices.radiusKm ?? OVERVIEW_KM
    if (looking.at !== 'place') return NOTHING
    return { kind: 'overview', place: looking.place, stations: around(stations, looking.place, choices.fuel, reachKm) }
  }
  const { start, referenceId } = from
  const ranking = rank({
    stations,
    from: start,
    ...choices,
    referenceId,
    keepId: selectedId,
    keepPastLimit: pinned,
    roads,
  })
  if (!ranking) return NOTHING
  const referencePicked = ranking.reference.station.id === referenceId
  return {
    kind: 'ranking',
    start,
    ...ranking,
    referencePicked,
    fromPosition: looking.at === 'position',
    best: ranking.list[0],
    cards: cardsOf(ranking, referencePicked, selectedId),
  }
}

/**
 * How far `show` compares stations, worked out without comparing them, with these road distances: as far as road
 * distances are needed. For an overview, or nothing ranked, the radius set (10 km in Auto).
 */
export function reachOf(stations: Station[], looking: Looking, choices: Choices, roads: RoadDistances | null = null) {
  const from = rankedFrom(stations, looking, choices.fuel)
  const km =
    from &&
    areaKm({
      stations,
      from: from.start,
      fuel: choices.fuel,
      radiusKm: choices.radiusKm,
      referenceId: from.referenceId,
      roads,
    })
  return km ?? choices.radiusKm ?? OVERVIEW_KM
}

/**
 * The best stations, best first. A picked reference goes in front; the default one stays where it ranks, or last.
 * The selected station, when it has no card otherwise, comes after them all.
 */
function cardsOf({ list, reference, kept }: Ranking, referencePicked: boolean, selectedId: string | null): Ranked[] {
  const best = list.slice(0, CARD_COUNT)
  const cards = referencePicked
    ? [reference, ...best.filter((r) => r !== reference)]
    : best.includes(reference)
      ? best
      : [...best, reference]
  const selected = kept ?? list.find((r) => r.station.id === selectedId)
  return selected && !cards.includes(selected) ? [...cards, selected] : cards
}

/**
 * The stations that get a solid sign on the map, most important first. In an overview nothing is ranked and no station
 * has a card, so only the lowest posted price gets one (the orange sign): black always means "has a card". The station
 * being looked at (`selectedId`, wide screens) gets one too, like any selected station.
 */
export function signsOf(shown: Shown, selectedId: string | null = null): Station[] {
  if (shown.kind === 'ranking') return shown.cards.map((ranked) => ranked.station)
  if (shown.kind !== 'overview') return []
  const lowest = shown.stations.slice(0, 1)
  const selected = shown.stations.find((station) => station.id === selectedId)
  return selected && !lowest.includes(selected) ? [...lowest, selected] : lowest
}

/** What the place chip says. */
export function placeName(looking: Looking): string {
  if (looking.at === 'position') return 'Ma position'
  if (looking.at === 'place') return looking.place.name
  return 'Où ?'
}
