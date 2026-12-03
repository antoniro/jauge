// Ranking stations by real savings. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
import type { Fuel, Point, Station } from './station'

export interface Ranked {
  station: Station
  /** its posted price for the chosen fuel type, in cents per litre */
  price: number
  /** distance from the starting point */
  km: number
  /** how much more driving than to the reference station, there and back; negative when this station is closer */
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
  /**
   * How far from the starting point stations were compared, in whole km: the search radius, stretched for a picked
   * reference or one out of reach. Every station selling the fuel this close is in the list, the reference among them.
   */
  radiusKm: number
  /** the station asked to be kept, compared like the others, when it is not in the list (beyond the area, not past the limit of a reference) */
  kept?: Ranked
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
  /** the reference the person picked; null = the closest station selling the fuel. Ignored once it is too far to drive for */
  referenceId: string | null
  /** a station to compare even beyond the area (the one in front, just released as the reference) */
  keepId?: string | null
}

const RADIUS_KM = 10
const WIDER_RADIUS_KM = 25
const ENOUGH_STATIONS = 5
/**
 * The farthest a picked reference can be from the person's position: the widest search radius the settings offer.
 * Past it the driving (12 $ there and back at 8 L/100 km) outweighs any price gap, so a station that far is not
 * where they would go anyway: it is somewhere else to start from (docs/adr/0003). Where the closest station is
 * itself almost that far, the limit is farther: see `reachKm`.
 */
export const MAX_RADIUS_KM = 50

/** The better option must beat the reference by this much, in cents. */
const WORTH_MENTIONING_CENTS = 50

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

/** The search radius before it is stretched: the one set, or 10 km widened to 25 km when fewer than 5 stations are found. */
function searchRadiusKm(kmsSorted: number[], radiusKm: number | null) {
  if (radiusKm != null) return radiusKm
  return kmsSorted.filter((km) => km <= RADIUS_KM).length < ENOUGH_STATIONS ? WIDER_RADIUS_KM : RADIUS_KM
}

/**
 * How far a picked reference can be: 50 km, or, in the countryside, as far as the default reference already
 * reaches (the closest station, plus the search radius around it, in whole km like the area compared). A pick is
 * then never refused where the closest station would be accepted: 51 km from the closest one, a station at 52 km is
 * a reference like any other, and so is every station the closest one's list compares.
 */
const reachKm = (kmsSorted: number[], searchKm: number) =>
  Math.max(MAX_RADIUS_KM, Math.ceil((kmsSorted[0] ?? 0) + searchKm))

/** What decides how far a reference can be from the position: the stations selling the fuel, and the radius set. */
export type Around = Pick<RankInput, 'stations' | 'fuel' | 'radiusKm'>

/**
 * A station farther than `reachKm` from the position is not a reference: tapping it makes it the starting point
 * instead, and a picked reference the person drives that far from is dropped. `rank` ignores one by the same rule.
 */
export function tooFarToDriveFor(position: Point, station: Point, { stations, fuel, radiusKm }: Around) {
  const kms = stations
    .filter((s) => s.prices[fuel] != null)
    .map((s) => roadKm(position, s))
    .sort((a, b) => a - b)
  return roadKm(position, station) > reachKm(kms, searchRadiusKm(kms, radiusKm))
}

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

  const kms = selling.map((x) => x.km)
  let radiusKm = searchRadiusKm(kms, input.radiusKm)
  const limitKm = reachKm(kms, radiusKm)
  const asked = input.referenceId ? selling.find((x) => x.station.id === input.referenceId) : undefined
  // a reference too far to drive for (tooFarToDriveFor) is no longer where the person would go
  const picked = asked && asked.km <= limitKm ? asked : undefined
  const ref = picked ?? selling[0]
  // The person would drive to the reference anyway: every station on this side of it, and the ones around it,
  // can be the better fill-up. So for a picked reference, or one beyond the radius (in the countryside), the area
  // reaches past the reference by the search radius. Whole km, so "à moins de 37 km" is true both ways.
  // It stops at the limit of a reference: a station past it is too far to drive for, so it gets no card, and
  // tapping it or "Ma référence" on it do the same thing (it becomes the starting point).
  if (picked || ref.km > radiusKm) radiusKm = Math.max(radiusKm, Math.min(limitKm, Math.ceil(ref.km + radiusKm)))
  const inside = selling.filter((x) => x.km <= radiusKm)

  const compare = (x: (typeof selling)[number]): Ranked => {
    // the reference is where the person would have gone anyway, so a closer station saves the driving in between
    const extraKm = (x.km - ref.km) * 2
    // litres burned (or not burned), at the reference's price per litre
    const detourCents = toCents(((extraKm * consumption) / 100) * ref.price)
    const priceCents = toCents((ref.price - x.price) * fillLitres)
    return { ...x, extraKm, priceCents, detourCents, realCents: priceCents - detourCents, isReference: x === ref }
  }
  const reference = compare(ref)
  const list = inside.map((x) => (x === ref ? reference : compare(x)))
  // on equal cents the reference comes first: a station that saves nothing is not a better fill-up than it
  list.sort((a, b) => b.realCents - a.realCents || +b.isReference - +a.isReference || a.km - b.km)
  const keep = input.keepId && !list.some((r) => r.station.id === input.keepId)
  const kept = keep ? selling.find((x) => x.station.id === input.keepId && x.km <= limitKm) : undefined
  return kept ? { list, reference, radiusKm, kept: compare(kept) } : { list, reference, radiusKm }
}

/** What the reference's card points to: the best fill-up, when going there instead saves at least 50 cents. */
export function betterOption(ranking: Ranking): Ranked | null {
  const best = ranking.list[0]
  return best && !best.isReference && best.realCents >= WORTH_MENTIONING_CENTS ? best : null
}
