// Ranking stations by real savings. Terms: GLOSSARY.md. Rules: docs/design/behaviour.md.
import type { CityHighway, ConsumptionMode, Trip } from './fuel'
import { consumptionOf, litres } from './fuel'
import type { Fuel, Point, Station } from './station'

/** A station's road distance from the starting point (src/app/roads): the fastest route, and its highway part. */
export interface RoadDistance {
  km: number
  highwayKm: number
}

/**
 * How the extra driving to a station is counted. 'roundTrip' (the default): there and back, for someone who goes to
 * fill up and comes back. 'oneWay': once, for someone on their way somewhere, where a station ahead costs about
 * nothing and one behind the full round trip, about one way on average.
 */
export type DetourCounted = 'roundTrip' | 'oneWay'

/**
 * The road distances measured from one starting point. They only count for that very point: from anywhere else, a
 * station's distance is the estimate until the distances from there are measured.
 */
export interface RoadDistances {
  from: Point
  byId: ReadonlyMap<string, RoadDistance>
}

export interface Ranked {
  station: Station
  /** its posted price for the chosen fuel type, in cents per litre */
  price: number
  /** distance from the starting point: by road, or the estimate */
  km: number
  /** `km` is the estimate (the straight line times 1.3): no road distance is known for this station */
  estimated: boolean
  /** `extraKm` involves an estimate: this station's distance or the reference's */
  extraEstimated: boolean
  /** how much more driving than to the reference station, counted as the person set it; negative when this station is closer */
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
  /** how the extra driving was counted, so the screen can say it */
  detourCounted: DetourCounted
  /** the station asked to be kept, compared like the others, when it is not in the list (beyond the area, not past the limit of a reference) */
  kept?: Ranked
}

export interface RankInput {
  stations: Station[]
  /** the starting point */
  from: Point
  fuel: Fuel
  fillLitres: number
  /** litres per 100 km, on average */
  consumption: number
  /** 'split': the person's own town and highway pair counts; else (the default) the average */
  consumptionMode?: ConsumptionMode
  /** litres per 100 km in town and on the highway, used only in 'split' mode */
  consumptionSplit?: CityHighway | null
  /** how the extra driving counts; there and back by default */
  detourCounted?: DetourCounted
  /** null = automatic: 10 km, widened to 25 km when fewer than 5 stations are found */
  radiusKm: number | null
  /** the reference the person picked; null = the closest station selling the fuel. Ignored once it is too far to drive for */
  referenceId: string | null
  /** a station to compare even beyond the area (the one in front, just released as the reference) */
  keepId?: string | null
  /** ...and even past the limit of a reference: the card in front when road distances moved it there (useScreen) */
  keepPastLimit?: boolean
  /** road distances, when they were measured from `from`; otherwise every distance is the estimate */
  roads?: RoadDistances | null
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
export const WORTH_MENTIONING_CENTS = 50

/** Without a road distance, a station's distance is estimated: the straight line times 1.3, shown with "≈". */
const ROAD_FACTOR = 1.3
const EARTH_KM = 6371

export function straightKm(a: Point, b: Point) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h))
}

export const estimatedKm = (a: Point, b: Point) => straightKm(a, b) * ROAD_FACTOR

/** Road distances count only from the point they were measured from. */
const measuredFrom = (roads: RoadDistances | null | undefined, from: Point) =>
  roads && roads.from.lat === from.lat && roads.from.lon === from.lon ? roads.byId : null

/** A station's trip from the starting point: by road when it was measured from there, else the estimate. */
function tripTo(from: Point, station: Station, byId: ReadonlyMap<string, RoadDistance> | null): Trip {
  const road = byId?.get(station.id)
  return road ? { km: road.km, highwayKm: road.highwayKm } : { km: estimatedKm(from, station), highwayKm: null }
}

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
export type Around = Pick<RankInput, 'stations' | 'fuel' | 'radiusKm' | 'roads'>

/**
 * A station farther than `reachKm` from the position is not a reference: tapping it makes it the starting point
 * instead, and a picked reference the person drives that far from is dropped. `rank` ignores one by the same rule.
 */
export function tooFarToDriveFor(position: Point, station: Station, { stations, fuel, radiusKm, roads }: Around) {
  const byId = measuredFrom(roads, position)
  const kms = stations
    .filter((s) => s.prices[fuel] != null)
    .map((s) => tripTo(position, s, byId).km)
    .sort((a, b) => a - b)
  return tripTo(position, station, byId).km > reachKm(kms, searchRadiusKm(kms, radiusKm))
}

/**
 * Whole cents, half a cent rounded away from zero, so a gain and a loss of the same size are written the same.
 * Amounts are rounded once, here: everything shown, compared and sorted uses these cents, so what the screen
 * says always adds up (the price line plus the detour line is the amount). The tiny margin absorbs floating-point
 * noise: 4,5 cents computed as 4,4999999 still rounds to 5.
 */
export const toCents = (cents: number) => Math.sign(cents) * Math.floor(Math.abs(cents) + 0.5 + 1e-6) || 0

/** What a fill-up costs at a posted price, in whole cents: 45 L at 130,7 ¢ is 5881,5 cents, written 58,82 $. */
export const fillCents = (price: number, litres: number) => toCents(price * litres)

/** The stations selling the fuel, closest first, with their trip from the starting point. */
function selling({ stations, from, fuel, roads }: Pick<RankInput, 'stations' | 'from' | 'fuel' | 'roads'>) {
  const byId = measuredFrom(roads, from)
  return stations
    .filter((s) => s.prices[fuel] != null)
    .map((station) => {
      const trip = tripTo(from, station, byId)
      return { station, price: station.prices[fuel]!, km: trip.km, trip, estimated: trip.highwayKm == null }
    })
    .sort((a, b) => a.km - b.km)
}

/** The reference, how far stations are compared, and how far a reference can be, among stations closest first. */
function area<T extends { station: Station; km: number }>(
  sorted: T[],
  radiusSet: number | null,
  referenceId: string | null,
) {
  const kms = sorted.map((x) => x.km)
  let radiusKm = searchRadiusKm(kms, radiusSet)
  const limitKm = reachKm(kms, radiusKm)
  const asked = referenceId ? sorted.find((x) => x.station.id === referenceId) : undefined
  // a reference too far to drive for (tooFarToDriveFor) is no longer where the person would go
  const picked = asked && asked.km <= limitKm ? asked : undefined
  const ref = picked ?? sorted[0]
  // The person would drive to the reference anyway: every station on this side of it, and the ones around it,
  // can be the better fill-up. So for a picked reference, or one beyond the radius (in the countryside), the area
  // reaches past the reference by the search radius. Whole km, so "à moins de 37 km" is true both ways.
  // It stops at the limit of a reference: a station past it is too far to drive for, so it gets no card, and
  // tapping it or "Ma référence" on it do the same thing (it becomes the starting point).
  if (picked || ref.km > radiusKm) radiusKm = Math.max(radiusKm, Math.min(limitKm, Math.ceil(ref.km + radiusKm)))
  return { ref, radiusKm, limitKm }
}

/**
 * How far `rank` compares stations (its `radiusKm`), without comparing them: as far as road distances are needed.
 * A picked reference whose estimate is past the limit of a reference may still be within it by road, if its straight
 * line is: the area then reaches it, so that its road distance is measured before the ranking lets it go. Null when
 * no station sells the fuel.
 */
export function areaKm(input: Pick<RankInput, 'stations' | 'from' | 'fuel' | 'radiusKm' | 'referenceId' | 'roads'>) {
  const sorted = selling(input)
  if (!sorted.length) return null
  const { radiusKm, limitKm } = area(sorted, input.radiusKm, input.referenceId)
  const picked = sorted.find((x) => x.estimated && x.station.id === input.referenceId)
  const straight = picked ? straightKm(input.from, picked.station) : Infinity
  return straight <= limitKm ? Math.max(radiusKm, Math.ceil(straight)) : radiusKm
}

/** Null when no station sells the fuel. */
export function rank(input: RankInput): Ranking | null {
  const { fillLitres } = input
  const use = consumptionOf({
    consumption: input.consumption,
    consumptionMode: input.consumptionMode ?? 'average',
    consumptionSplit: input.consumptionSplit ?? null,
  })
  const detourCounted = input.detourCounted ?? 'roundTrip'
  const ways = detourCounted === 'oneWay' ? 1 : 2
  const sorted = selling(input)
  if (!sorted.length) return null
  const { ref, radiusKm, limitKm } = area(sorted, input.radiusKm, input.referenceId)
  const inside = sorted.filter((x) => x.km <= radiusKm)

  const compare = ({ trip, ...x }: (typeof sorted)[number]): Ranked => {
    // the reference is where the person would have gone anyway, so a closer station saves the driving in between
    const extraKm = (x.km - ref.km) * ways
    // the litres burned there and back, or one way (or not burned), each road at its own consumption, at the
    // reference's price
    const extraLitres = (litres(trip, use) - litres(ref.trip, use)) * ways
    const detourCents = toCents(extraLitres * ref.price)
    const priceCents = toCents((ref.price - x.price) * fillLitres)
    return {
      ...x,
      extraKm,
      extraEstimated: x.estimated || ref.estimated,
      priceCents,
      detourCents,
      realCents: priceCents - detourCents,
      isReference: x.station === ref.station,
    }
  }
  const reference = compare(ref)
  const list = inside.map((x) => (x === ref ? reference : compare(x)))
  // on equal cents the reference comes first: a station that saves nothing is not a better fill-up than it
  list.sort((a, b) => b.realCents - a.realCents || +b.isReference - +a.isReference || a.km - b.km)
  const keep = input.keepId && !list.some((r) => r.station.id === input.keepId)
  const kept = keep
    ? sorted.find((x) => x.station.id === input.keepId && (input.keepPastLimit || x.km <= limitKm))
    : undefined
  return kept
    ? { list, reference, radiusKm, detourCounted, kept: compare(kept) }
    : { list, reference, radiusKm, detourCounted }
}

/**
 * What the reference's card says about going elsewhere, from the best fill-up's real savings in whole cents:
 * - 'better': another station saves at least `WORTH_MENTIONING_CENTS` (50 ¢) — "Il y a mieux"
 * - 'close': another station saves 1–49 ¢ — "Bon choix, à quelques sous près"
 * - 'none': nothing saves even 1 ¢ — "Rien de mieux"
 */
export type ReferenceVerdict =
  { kind: 'better'; station: Ranked } | { kind: 'close'; station: Ranked } | { kind: 'none'; station: null }

export function referenceVerdict(ranking: Ranking): ReferenceVerdict {
  const best = ranking.list[0]
  if (!best || best.isReference || best.realCents <= 0) return { kind: 'none', station: null }
  if (best.realCents >= WORTH_MENTIONING_CENTS) return { kind: 'better', station: best }
  return { kind: 'close', station: best }
}

/** What the reference's card points to as worth the detour: the best fill-up, when it saves at least 50 cents. */
export function betterOption(ranking: Ranking): Ranked | null {
  const verdict = referenceVerdict(ranking)
  return verdict.kind === 'better' ? verdict.station : null
}
