// Where the person is looking, and what the screen shows there. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
//
// A place chosen by hand is never treated as a position (docs/adr/0004): it first gives an overview, and the
// station the person taps there becomes both the starting point and the reference.
import type { Place } from './places'
import { around } from './places'
import type { Ranked, Ranking } from './ranking'
import { betterOption, rank } from './ranking'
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
  /** litres per 100 km */
  consumption: number
  /** null = automatic */
  radiusKm: number | null
}

/** Stations ranked by real savings from a starting point. */
export interface RankingShown extends Ranking {
  kind: 'ranking'
  /** the starting point: the person's position, or the station they tapped in a place */
  start: Point
  /** the reference is one the person picked, not the closest station by default */
  referencePicked: boolean
  /** the best fill-up: the first of the list */
  best: Ranked
  /** on a picked reference: the best fill-up, when it is worth mentioning */
  better: Ranked | null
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
/** In an overview nothing is ranked: the few lowest posted prices simply get the solid signs. */
const OVERVIEW_SIGNS = 8
const OVERVIEW_KM = 10

const NOTHING: Shown = { kind: 'nothing' }

export function show(stations: Station[], looking: Looking, choices: Choices): Shown {
  if (looking.at === 'nowhere' || !stations.length) return NOTHING

  let start: Point
  let referenceId: string | null
  if (looking.at === 'position') {
    start = looking.position
    referenceId = looking.referenceId
  } else {
    const station = stations.find((s) => s.id === looking.startId)
    // no starting point yet, or one that does not sell this fuel
    if (station?.prices[choices.fuel] == null) {
      const reachKm = choices.radiusKm ?? OVERVIEW_KM
      return {
        kind: 'overview',
        place: looking.place,
        stations: around(stations, looking.place, choices.fuel, reachKm),
      }
    }
    start = station
    referenceId = station.id
  }

  const ranking = rank({ stations, from: start, ...choices, referenceId })
  if (!ranking) return NOTHING
  const referencePicked = ranking.reference.station.id === referenceId
  return {
    kind: 'ranking',
    start,
    ...ranking,
    referencePicked,
    best: ranking.list[0],
    better: referencePicked ? betterOption(ranking) : null,
    cards: cardsOf(ranking, referencePicked),
  }
}

/** The best stations, best first. A picked reference goes in front; the default one stays where it ranks, or last. */
function cardsOf({ list, reference }: Ranking, referencePicked: boolean): Ranked[] {
  const cards = list.slice(0, CARD_COUNT)
  if (referencePicked) return [reference, ...cards.filter((ranked) => ranked !== reference)]
  return cards.includes(reference) ? cards : [...cards, reference]
}

/** The stations that get a solid sign on the map, most important first. */
export function signsOf(shown: Shown): Station[] {
  if (shown.kind === 'ranking') return shown.cards.map((ranked) => ranked.station)
  if (shown.kind === 'overview') return shown.stations.slice(0, OVERVIEW_SIGNS)
  return []
}

/** What the place chip says. */
export function placeName(looking: Looking): string {
  if (looking.at === 'position') return 'Ma position'
  if (looking.at === 'place') return looking.place.name
  return 'Où ?'
}
