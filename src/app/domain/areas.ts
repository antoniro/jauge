// Area prices: the lowest posted price among the stations of one area, shown on the map when it is zoomed out.
import type { Bounds } from './places'
import { middle } from './places'
import { straightKm } from './ranking'
import type { Fuel, Point, Station } from './station'
import { townKey, townName } from './station'

export interface AreaPrice extends Point {
  /** tells one bubble from another: the same for as long as it sits at the same spot under the same name */
  key: string
  name: string
  /** the station with the lowest posted price in the area */
  lowest: Station
  price: number
  /** how many stations it speaks for */
  stations: number
  /** how many people live in the city it is named after, when that is a known city (`known`); 0 for any other place */
  residents: number
  /** the box around the area's stations */
  bounds: Bounds
}

/** Fewer stations than this do not speak for a whole administrative region. */
const REGION_MIN_STATIONS = 5

const lowestOf = (group: Station[], fuel: Fuel) => group.reduce((a, b) => (b.prices[fuel]! < a.prices[fuel]! ? b : a))
const middleOf = (group: Station[]): Point => ({
  lat: middle(group.map((s) => s.lat)),
  lon: middle(group.map((s) => s.lon)),
})
const boundsOf = (group: Point[]): Bounds => {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { lat, lon } of group) {
    west = Math.min(west, lon)
    east = Math.max(east, lon)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  return [west, south, east, north]
}
const sortedByKey = <T>(groups: Map<string, T>) => [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

/** Sorts things into groups by a name (`groupOf`). */
function grouped<T>(things: T[], groupOf: (thing: T) => string) {
  const groups = new Map<string, T[]>()
  for (const thing of things) {
    const name = groupOf(thing)
    const group = groups.get(name)
    if (group) group.push(thing)
    else groups.set(name, [thing])
  }
  return groups
}

/**
 * One price per administrative region, placed in the middle of the region's stations. Regions are far too big to
 * say where a price is (Montérégie runs from Saint-Zotique to Saint-Jean): they are only for the whole province.
 */
export function regionPrices(stations: Station[], fuel: Fuel): AreaPrice[] {
  const selling = stations.filter((s) => s.prices[fuel] != null)
  return [...grouped(selling, (s) => s.region)]
    .filter(([, group]) => group.length >= REGION_MIN_STATIONS)
    .map(([name, group]) => {
      const lowest = lowestOf(group, fuel)
      return {
        key: name,
        name,
        lowest,
        price: lowest.prices[fuel]!,
        stations: group.length,
        residents: 0,
        ...middleOf(group),
        bounds: boundsOf(group),
      }
    })
}

/** The name of a part of a town (a borough, a sector), and where the map writes it. */
export interface PlaceLabel extends Point {
  key: string
  name: string
}

/** A bubble's stations are about this close to each other on screen, in px, whatever the zoom. */
const REACH_PX = 48
/** Two bubbles with the name of the same town are at least this many reaches apart: about a phone's width on screen. */
const SAME_NAME_APART = 8
/** A part of a town names the stations this close to where the map writes it, in km: the far side of a big borough. */
const PART_NEAR_KM = 6
/** A name on the map is a part of the town whose station is nearest to it, and no farther than this, in km. */
const PART_OF_KM = 2
/** The length of one screen px at zoom 0, in km, at the latitude most stations are at (46.5°). */
const KM_PER_PX = (40075 * Math.cos((46.5 * Math.PI) / 180)) / 512

/**
 * How far a town bubble reaches at a zoom, in km: every station it speaks for is within that distance of the same
 * spot, and its cheapest one within that distance of the bubble itself. About 20 km at zoom 7, 10 km at zoom 8,
 * 5 km at zoom 9, 1.3 km at zoom 11: always about the width of the bubble on screen.
 */
export const reachKmAt = (zoom: number) => (REACH_PX * KM_PER_PX) / 2 ** zoom

/** Finds what is around a point without measuring the distance to everything: points are kept in squares `km` wide. */
class Nearby<T extends Point> {
  private readonly squares = new Map<string, T[]>()
  private readonly latStep: number
  private readonly lonStep: number

  constructor(km: number) {
    this.latStep = km / 111
    // a degree of longitude shrinks going north: sized for the far north, the squares are `km` wide or more everywhere
    this.lonStep = km / (111 * Math.cos((64 * Math.PI) / 180))
  }

  add(point: T) {
    const key = `${Math.floor(point.lat / this.latStep)}:${Math.floor(point.lon / this.lonStep)}`
    const square = this.squares.get(key)
    if (square) square.push(point)
    else this.squares.set(key, [point])
  }

  /** The closest point to `at` that is within `km` of it. */
  nearest(at: Point, km: number): T | null {
    const row = Math.floor(at.lat / this.latStep)
    const column = Math.floor(at.lon / this.lonStep)
    let nearest: T | null = null
    let best = km
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = column - 1; c <= column + 1; c++) {
        for (const point of this.squares.get(`${r}:${c}`) ?? []) {
          const d = straightKm(at, point)
          if (d <= best) {
            best = d
            nearest = point
          }
        }
      }
    }
    return nearest
  }
}

/** The order of two bubbles people know as well as each other: see `winsOver`. */
function alikeOrder(a: AreaPrice, b: AreaPrice) {
  const weight = (area: AreaPrice) => Math.floor(Math.log2(area.stations) / 2)
  return weight(b) - weight(a) || a.price - b.price || b.stations - a.stations || (a.key < b.key ? -1 : 1)
}

/**
 * The usual order of bubbles where they would overlap: the cities people know first, the biggest first; then the
 * one that speaks for more stations (a village gives way to a town, a town to a bigger one: four times as many or
 * so), and of two alike the cheaper. Always in the same order: two bubbles at the same price never swap places.
 * A clearly cheaper bubble still wins over one people know as well (`winsOver`).
 */
export function weightiestFirst(a: AreaPrice, b: AreaPrice) {
  return b.residents - a.residents || alikeOrder(a, b)
}

/** A known city this many times as big as another is clearly the one people know better. */
const CLEARLY_BIGGER = 2

/**
 * Do people clearly know `a` better than `b`? A known city (40 000 residents or more: knownCities.ts), next to
 * a place that is not one, or to a known city less than half its size: Terrebonne next to
 * Saint-Roch-de-l'Achigan, Laval next to Saint-Eustache. A part of a city (a borough, a sector) is not the city.
 */
export function betterKnown(a: AreaPrice, b: AreaPrice) {
  return a.residents > 0 && a.residents >= CLEARLY_BIGGER * b.residents
}

/** 5 ¢/L, in tenths of a cent as prices are shown: a bubble this much cheaper wins the space, whatever its size. */
const CLEARLY_CHEAPER = 50
const tenths = (price: number) => Math.round(price * 10)

/**
 * Does `a` keep the space where it and `b` would overlap? The one people clearly know better does, whatever the
 * prices (`betterKnown`: Terrebonne at 142,9 before Saint-Roch-de-l'Achigan at 131,5). Of two that people know as
 * well as each other, the cheaper one when it is at least 5 ¢ cheaper (Saint-Roch-de-l'Achigan at 131,5 before
 * Saint-Lin–Laurentides at 155,9); otherwise the one that speaks for more stations, then the cheaper.
 */
export function winsOver(a: AreaPrice, b: AreaPrice) {
  if (betterKnown(a, b)) return true
  if (betterKnown(b, a)) return false
  const cheaperBy = tenths(b.price) - tenths(a.price)
  if (Math.abs(cheaperBy) >= CLEARLY_CHEAPER) return cheaperBy > 0
  return alikeOrder(a, b) < 0
}

/** One name at a time: of the bubbles that share a name, only the cheapest is kept. */
export function oneOfEachName(areas: AreaPrice[]): AreaPrice[] {
  const cheapest = new Map<string, AreaPrice>()
  for (const area of areas) {
    const other = cheapest.get(area.name)
    if (!other || area.price < other.price || (area.price === other.price && area.key < other.key)) {
      cheapest.set(area.name, area)
    }
  }
  return areas.filter((area) => cheapest.get(area.name) === area)
}

/**
 * One price per town, per part of a big town, or for several towns together: the stations selling the fuel, in
 * groups no wider than `reachKm` around one spot, each with its lowest price.
 *
 * A group is named after the place most of its stations are in, not after its cheapest station:
 *   - the town with the most stations in it, when the group holds the middle of that town. The bubble then sits
 *     in the middle of that town's stations, so the name is where people expect it and is written only once;
 *   - holding only a far part of that town, the part itself, when the map names one close by (`parts`: a borough,
 *     a sector) and most of the group is in that town. Of the groups around one such name, the cheapest takes it,
 *     and its bubble speaks for the others too;
 *   - failing that, the next town in the group, the same way;
 *   - and when nothing else names it (the other end of a town stretched along a road), the town again, unless
 *     a bubble with that name and no higher price is nearby (`SAME_NAME_APART`): that one says enough, and
 *     speaks for these stations too.
 *
 * The cheapest station is never farther than `reachKm` from a bubble named after a town; a named part of a town
 * speaks for the whole part, from where its name is written.
 *
 * A bubble named after a known city (`known`: how many people live in each, by the key of the town) says how many
 * live there; one named after a part of it does not: Anjou is not Montréal.
 */
export function townPrices(
  stations: Station[],
  fuel: Fuel,
  reachKm: number,
  parts: PlaceLabel[] = [],
  known: ReadonlyMap<string, number> = new Map(),
): AreaPrice[] {
  const selling = stations.filter((s) => s.prices[fuel] != null)
  const closestTo = (at: Point, group: Station[]) =>
    group.reduce((a, b) => (straightKm(at, b) < straightKm(at, a) ? b : a))
  const cheapestFirst = <T extends { lowest: Station; spot: string }>(a: T, b: T) =>
    a.lowest.prices[fuel]! - b.lowest.prices[fuel]! || (a.spot < b.spot ? -1 : 1)

  // towns: the middle of each one's stations, and the station closest to it (its heart)
  const towns = new Map(
    sortedByKey(grouped(selling, townKey)).map(([key, group]) => {
      const at = middleOf(group)
      const residents = known.get(key) ?? 0
      return [key, { name: townName(group), at, heart: closestTo(at, group), size: group.length, residents }]
    }),
  )

  // the parts of each town: a name on the map belongs to the town of the station nearest to it
  const close = new Nearby<Station>(PART_OF_KM)
  for (const station of selling) close.add(station)
  const partsOf = new Map<string, PlaceLabel[]>()
  for (const part of parts) {
    const nearest = close.nearest(part, PART_OF_KM)
    if (!nearest) continue
    const others = partsOf.get(townKey(nearest))
    if (others) others.push(part)
    else partsOf.set(townKey(nearest), [part])
  }

  // The spots the groups form around are at least `reachKm` apart. The hearts of the towns come first, biggest
  // town first, so a town is cut in two only when it is wider than a bubble reaches; what is left over (the far
  // ends of a big town) gathers around its cheapest stations.
  const spots = new Nearby<Station>(reachKm)
  const hearts = [...towns.values()].sort((a, b) => b.size - a.size).map((town) => town.heart)
  const byPrice = selling.toSorted((a, b) => a.prices[fuel]! - b.prices[fuel]! || (a.id < b.id ? -1 : 1))
  for (const station of [...hearts, ...byPrice]) if (!spots.nearest(station, reachKm)) spots.add(station)

  /** A name a group could take, and where its bubble would then sit. */
  interface Naming {
    name: string
    /** the first of these that the cheapest station is close to */
    spots: Point[]
    /** how many people live in the town that gives the name, when it is a known city */
    residents: number
    /** the part of a town that gives the name: one bubble only */
    part?: PlaceLabel
    /** a far end of the town: only when its name is not written nearby */
    farEnd?: boolean
  }
  const groups = [...grouped(selling, (s) => spots.nearest(s, reachKm)!.id)]
    .map(([spot, group]) => {
      const lowest = lowestOf(group, fuel)
      // the towns the group has stations in, the one with the most first
      const inside = [...grouped(group, townKey)].sort(
        ([a, ofA], [b, ofB]) => ofB.length - ofA.length || towns.get(b)!.size - towns.get(a)!.size || (a < b ? -1 : 1),
      )
      const namings = inside.map(([key, ofTown]): Naming => {
        const town = towns.get(key)!
        const name = town.name || lowest.name
        const { residents } = town
        if (ofTown.includes(town.heart)) return { name, residents, spots: [town.at, town.heart] }
        const middle = middleOf(ofTown)
        // a part of a town names a group that is mostly in that town, not one with a few of its stations
        const mostly = 2 * ofTown.length >= group.length
        const part = mostly && closestWithin(partsOf.get(key) ?? [], middle, Math.max(reachKm, PART_NEAR_KM))
        return part
          ? { name: part.name, residents: 0, spots: [part], part }
          : { name, residents, spots: [middle], farEnd: true }
      })
      return { spot, group, lowest, namings }
    })
    .sort(cheapestFirst)

  const areas: AreaPrice[] = []
  /** the bubble of each named part, and the groups that got none */
  const ofPart = new Map<string, AreaPrice>()
  const quiet: typeof groups = []
  const keep = ({ group, lowest }: (typeof groups)[number], { name, residents, spots, part }: Naming) => {
    // a named part is where the map writes its name; a town, on the first of its spots the cheapest station is close to
    const at = part ?? spots.find((point) => straightKm(point, lowest) <= reachKm) ?? lowest
    const area: AreaPrice = {
      key: `${name}@${at.lat.toFixed(4)},${at.lon.toFixed(4)}`,
      name,
      lat: at.lat,
      lon: at.lon,
      lowest,
      price: lowest.prices[fuel]!,
      stations: group.length,
      residents,
      bounds: boundsOf(group),
    }
    areas.push(area)
    if (part) ofPart.set(part.key, area)
  }
  // the middle of a town, or a named part of one: the cheapest group has the first pick of a part
  for (const group of groups) {
    const naming = group.namings.find(({ part, farEnd }) => !farEnd && !(part && ofPart.has(part.key)))
    if (naming) keep(group, naming)
    else quiet.push(group)
  }
  for (const group of quiet) {
    const price = group.lowest.prices[fuel]!
    /** the bubble that already says enough for a far end: the town's name, close by, at no higher price */
    const saysEnough = ({ name, spots: [middle] }: Naming) =>
      closestWithin(
        areas.filter((other) => other.name === name && other.price <= price),
        middle,
        SAME_NAME_APART * reachKm,
      )
    // the far end of a town with no named part here: its name again, unless a bubble nearby says enough
    const naming = group.namings.find((naming) => naming.farEnd && !saysEnough(naming))
    if (naming) {
      keep(group, naming)
      continue
    }
    // otherwise the bubble that has the name (of the part, or of the town) speaks for these stations too
    const speaker = group.namings
      .map((naming) => (naming.part ? ofPart.get(naming.part.key) : saysEnough(naming)))
      .find((area) => area != null)
    if (speaker) {
      speaker.stations += group.group.length
      speaker.bounds = boundsOf([...group.group, ...cornersOf(speaker.bounds)])
    }
  }
  return areas
}

/** Two opposite corners of a box: enough to make another box that holds it. */
const cornersOf = ([west, south, east, north]: Bounds): Point[] => [
  { lat: south, lon: west },
  { lat: north, lon: east },
]

/** The closest of `points` to `at` that is within `km` of it. */
function closestWithin<T extends Point>(points: T[], at: Point, km: number): T | null {
  let closest: T | null = null
  let best = km
  for (const point of points) {
    const d = straightKm(at, point)
    if (d <= best) {
      best = d
      closest = point
    }
  }
  return closest
}
