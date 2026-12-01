// Ranking stations by real savings. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
import type { Fuel, Point, Station } from './station'

export interface Ranked {
  station: Station
  /** its posted price for the chosen fuel type, in cents per litre */
  price: number
  /** distance from the starting point */
  km: number
  /** how much farther than the reference station, there and back */
  extraKm: number
  priceSaving: number
  detourCost: number
  /** the price saving minus the detour cost; can be zero or negative */
  realSavings: number
  isReference: boolean
}

export interface Ranking {
  /** highest real savings first */
  list: Ranked[]
  /** null only when no station sells the fuel */
  reference: Ranked | null
  radiusKm: number
}

export interface RankInput {
  stations: Station[]
  /** the starting point */
  from: Point
  fuel: Fuel
  fillLitres: number
  /** litres per 100 km */
  consumption: number
  /** null = automatic: 10 km, widened to 25 km when fewer than 5 stations are found */
  radiusKm?: number | null
  /** the reference the person picked; without it, the closest station selling the fuel */
  referenceId?: string | null
}

const RADIUS_KM = 10
const WIDER_RADIUS_KM = 25
const ENOUGH_STATIONS = 5
/** The better option must beat the reference by this much, in dollars. */
const WORTH_MENTIONING = 0.5

/** There is no routing service: distances are the straight line times 1.3, always shown with "≈". */
const ROAD_FACTOR = 1.3
const EARTH_KM = 6371

export function straightKm(a: Point, b: Point) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h))
}

export const roadKm = (a: Point, b: Point) => straightKm(a, b) * ROAD_FACTOR

export function rank(input: RankInput): Ranking {
  const { fuel, fillLitres, consumption } = input
  const selling = input.stations
    .filter((s) => s.prices[fuel] != null)
    .map((station) => ({ station, price: station.prices[fuel]!, km: roadKm(input.from, station) }))
    .sort((a, b) => a.km - b.km)
  let radiusKm = input.radiusKm ?? RADIUS_KM
  if (!selling.length) return { list: [], reference: null, radiusKm }

  const ref = (input.referenceId && selling.find((x) => x.station.id === input.referenceId)) || selling[0]
  let inside = selling.filter((x) => x.km <= radiusKm)
  if (inside.length < ENOUGH_STATIONS && input.radiusKm == null) {
    radiusKm = WIDER_RADIUS_KM
    inside = selling.filter((x) => x.km <= radiusKm)
  }
  // a picked reference stays in the list even outside the radius
  if (!inside.includes(ref)) inside.push(ref)

  const list = inside.map((x): Ranked => {
    const extraKm = Math.max(0, x.km - ref.km) * 2
    const detourCost = ((extraKm * consumption) / 100) * (ref.price / 100)
    const priceSaving = ((ref.price - x.price) / 100) * fillLitres
    return { ...x, extraKm, detourCost, priceSaving, realSavings: priceSaving - detourCost, isReference: x === ref }
  })
  list.sort((a, b) => b.realSavings - a.realSavings || a.km - b.km)
  return { list, reference: list.find((r) => r.isReference)!, radiusKm }
}

/** On a reference the person picked: the best fill-up, when it saves at least 50 cents more. */
export function betterOption(ranking: Ranking): Ranked | null {
  const best = ranking.list[0]
  return best && !best.isReference && best.realSavings >= WORTH_MENTIONING ? best : null
}
