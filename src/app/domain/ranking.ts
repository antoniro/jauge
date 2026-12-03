// Ranking stations by real savings. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
import type { Fuel, Point, Station } from './station'

export interface Ranked {
  station: Station
  /** its posted price for the chosen fuel type, in cents per litre */
  price: number
  /** distance from the starting point */
  km: number
  /** how much more driving than to the reference station, there and back; negative when this station is closer. 0 under 50 m */
  extraKm: number
  /** what its price saves on the fill, in whole cents (rounded) */
  priceCents: number
  /** what that driving costs, in whole cents (rounded); negative when this station is closer: the driving it saves */
  detourCents: number
  /** the real savings in cents: exactly the price saving minus the detour cost, as shown. Can be zero or negative */
  realCents: number
  isReference: boolean
}

export interface Ranking {
  /** highest real savings first */
  list: Ranked[]
  reference: Ranked
  /** the search radius that was used */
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
  radiusKm: number | null
  /** the reference the person picked; null = the closest station selling the fuel */
  referenceId: string | null
}

const RADIUS_KM = 10
const WIDER_RADIUS_KM = 25
const ENOUGH_STATIONS = 5
/** The better option must beat the reference by this much, in cents. */
const WORTH_MENTIONING_CENTS = 50
/** Under 50 m a distance is written "0,0 km", so it counts as no distance at all. */
const NO_DISTANCE_KM = 0.05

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

/**
 * Whole cents, half a cent rounded away from zero, so a gain and a loss of the same size are written the same.
 * Amounts are rounded once, here: everything shown, compared and sorted uses these cents, so what the screen
 * says always adds up (the price line plus the detour line is the amount). The tiny margin absorbs floating-point
 * noise: 4,5 cents computed as 4,4999999 still rounds to 5.
 */
export const toCents = (cents: number) => Math.sign(cents) * Math.floor(Math.abs(cents) + 0.5 + 1e-6) || 0

/** Null when no station sells the fuel. */
export function rank(input: RankInput): Ranking | null {
  const { fuel, fillLitres, consumption } = input
  const selling = input.stations
    .filter((s) => s.prices[fuel] != null)
    .map((station) => ({ station, price: station.prices[fuel]!, km: roadKm(input.from, station) }))
    .sort((a, b) => a.km - b.km)
  if (!selling.length) return null

  const ref = (input.referenceId && selling.find((x) => x.station.id === input.referenceId)) || selling[0]
  let radiusKm = input.radiusKm ?? RADIUS_KM
  let inside = selling.filter((x) => x.km <= radiusKm)
  if (inside.length < ENOUGH_STATIONS && input.radiusKm == null) {
    radiusKm = WIDER_RADIUS_KM
    inside = selling.filter((x) => x.km <= radiusKm)
  }
  // a picked reference stays in the list even outside the radius
  if (!inside.includes(ref)) inside.push(ref)

  const compare = (x: (typeof selling)[number]): Ranked => {
    // the reference is where the person would have gone anyway, so a closer station saves the driving in between
    const rawExtraKm = (x.km - ref.km) * 2
    const extraKm = Math.abs(rawExtraKm) < NO_DISTANCE_KM ? 0 : rawExtraKm
    // litres burned (or not burned), at the reference's price per litre
    const detourCents = toCents(((extraKm * consumption) / 100) * ref.price)
    const priceCents = toCents((ref.price - x.price) * fillLitres)
    return { ...x, extraKm, priceCents, detourCents, realCents: priceCents - detourCents, isReference: x === ref }
  }
  const reference = compare(ref)
  const list = inside.map((x) => (x === ref ? reference : compare(x)))
  // on equal cents the reference comes first: a station that saves nothing is not a better fill-up than it
  list.sort((a, b) => b.realCents - a.realCents || +b.isReference - +a.isReference || a.km - b.km)
  return { list, reference, radiusKm }
}

/** What the reference's card points to: the best fill-up, when going there instead saves at least 50 cents. */
export function betterOption(ranking: Ranking): Ranked | null {
  const best = ranking.list[0]
  return best && !best.isReference && best.realCents >= WORTH_MENTIONING_CENTS ? best : null
}
