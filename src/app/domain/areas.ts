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
  /**
   * how much the place it is named after counts on the map (`outranks`): how many stations the town has, whatever
   * their fuel; for a part of a town (a borough, a sector), how many of the town's stations are nearest to its name
   */
  weight: number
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
        weight: group.length,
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
/** The length of one screen px at zoom 0, in km, at a latitude: a px covers less ground further north. */
const kmPerPxAt = (latitude: number) => (40075 * Math.cos((latitude * Math.PI) / 180)) / 512

/**
 * How far a town bubble reaches at a zoom, in km, around the `latitude` most stations are at (the middle one's):
 * every station it speaks for is within that distance of the same spot, and its cheapest one within that distance
 * of the bubble itself. About 20 km at zoom 7, 10 km at zoom 8, 5 km at zoom 9, 1.3 km at zoom 11: always about
 * the width of the bubble on screen.
 */
export const reachKmAt = (zoom: number, latitude: number) => (REACH_PX * kmPerPxAt(latitude)) / 2 ** zoom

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

/** The order of two bubbles neither of which outranks the other: see `winsOver`. */
function alikeOrder(a: AreaPrice, b: AreaPrice) {
  // about as many stations: 1 to 3, 4 to 15, 16 to 63...
  const size = (area: AreaPrice) => Math.floor(Math.log2(Math.max(1, area.weight)) / 2)
  return size(b) - size(a) || a.price - b.price || b.weight - a.weight || (a.key < b.key ? -1 : 1)
}

/**
 * The usual order of bubbles where they would overlap: the place with the most stations first; of two about as
 * big, the cheaper. Always in the same order: two bubbles at the same price never swap places. A clearly cheaper
 * bubble can still win over a bigger one (`winsOver`), but never over one that outranks it.
 */
export function weightiestFirst(a: AreaPrice, b: AreaPrice) {
  return b.weight - a.weight || alikeOrder(a, b)
}

/**
 * A place with this many times the stations of another, counting 2 more on each side, is clearly the bigger one:
 * 31 stations against 3, 7 against 1, but not 3 against 1 (the 2 keep a few stations from deciding on their own).
 */
const CLEARLY_BIGGER = 3
const COUNTED_MORE = 2
/**
 * So is a place with twice the stations of another and at least 20 more: Montréal (187) against Laval (71), Laval
 * against Terrebonne (31). Between small places (16 against 6) the price still decides.
 */
const TWICE_AS_BIG = 2
const MANY_MORE = 20

/**
 * Is `a`'s place clearly bigger than `b`'s, so that `b` never hides it? Terrebonne (31 stations) next to
 * Saint-Roch-de-l'Achigan (3), Laval (71) next to Saint-Eustache (18), Montréal (187) next to Laval. It is an
 * order: a place outranks every place that one outranks.
 */
export function outranks(a: AreaPrice, b: AreaPrice) {
  return (
    a.weight + COUNTED_MORE >= CLEARLY_BIGGER * (b.weight + COUNTED_MORE) ||
    (a.weight >= TWICE_AS_BIG * b.weight && a.weight - b.weight >= MANY_MORE)
  )
}

/** 5 ¢/L, in tenths of a cent as prices are shown: a bubble this much cheaper wins the space, unless outranked. */
const CLEARLY_CHEAPER = 50
const tenths = (price: number) => Math.round(price * 10)

/**
 * Does `a` keep the space where it and `b` would overlap? The one that outranks the other does, whatever the
 * prices (Terrebonne at 142,9 before Saint-Roch-de-l'Achigan at 131,5). Otherwise the cheaper one when it is at
 * least 5 ¢ cheaper (Saint-Roch-de-l'Achigan at 131,5 before Saint-Lin–Laurentides at 155,9); otherwise the one
 * whose place is clearly bigger, then the cheaper.
 */
export function winsOver(a: AreaPrice, b: AreaPrice) {
  if (outranks(a, b)) return true
  if (outranks(b, a)) return false
  const cheaperBy = tenths(b.price) - tenths(a.price)
  if (Math.abs(cheaperBy) >= CLEARLY_CHEAPER) return cheaperBy > 0
  return alikeOrder(a, b) < 0
}

/**
 * The fewest stations a place needs for its bubble to be shown at a zoom, in whole half zoom levels as bubbles are
 * grouped: from far out only the busier places, so that the map is not a carpet of villages. A cheap village
 * still shows a little closer in.
 */
export function minWeightAt(zoom: number) {
  const step = Math.floor(zoom * 2) / 2
  return step < 8 ? 5 : step < 9 ? 4 : step < 9.5 ? 3 : step < 10 ? 2 : 1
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
 * Each bubble weighs what the place it is named after does, the same at every zoom and for every fuel: a town,
 * and each far end of it, as many as the town has stations; a part of a town, as many of the town's stations as
 * are nearer its name than the middle of the town or any other part's name. Anjou is not Montréal.
 */
export function townPrices(stations: Station[], fuel: Fuel, reachKm: number, parts: PlaceLabel[] = []): AreaPrice[] {
  const selling = stations.filter((s) => s.prices[fuel] != null)
  const closestTo = (at: Point, group: Station[]) =>
    group.reduce((a, b) => (straightKm(at, b) < straightKm(at, a) ? b : a))
  const cheapestFirst = <T extends { lowest: Station; spot: string }>(a: T, b: T) =>
    a.lowest.prices[fuel]! - b.lowest.prices[fuel]! || (a.spot < b.spot ? -1 : 1)

  // every station of each town, whatever it sells: what the town and its parts weigh
  const everyStation = grouped(stations, townKey)
  // towns: the middle of each one's stations, and the station closest to it (its heart)
  const towns = new Map(
    sortedByKey(grouped(selling, townKey)).map(([key, group]) => {
      const at = middleOf(group)
      const weight = everyStation.get(key)!.length
      return [key, { name: townName(group), at, heart: closestTo(at, group), size: group.length, weight }]
    }),
  )

  // the parts of each town: a name on the map belongs to the town of the station nearest to it
  const close = new Nearby<Station>(PART_OF_KM)
  for (const station of stations) close.add(station)
  const partsOf = new Map<string, PlaceLabel[]>()
  for (const part of parts) {
    const nearest = close.nearest(part, PART_OF_KM)
    if (!nearest) continue
    const others = partsOf.get(townKey(nearest))
    if (others) others.push(part)
    else partsOf.set(townKey(nearest), [part])
  }
  // and what each part weighs: the stations of its town nearer its name than the town's middle or another part's
  const partWeight = new Map<string, number>()
  for (const [key, ofTown] of partsOf) {
    const group = everyStation.get(key)!
    const middle: Point = middleOf(group)
    for (const station of group) {
      const nearest = closestWithin([middle, ...ofTown], station, Infinity)
      if (nearest && nearest !== middle) {
        const part = nearest as PlaceLabel
        partWeight.set(part.key, (partWeight.get(part.key) ?? 0) + 1)
      }
    }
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
    /** what the place that gives the name weighs */
    weight: number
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
        const { weight } = town
        if (ofTown.includes(town.heart)) return { name, weight, spots: [town.at, town.heart] }
        const middle = middleOf(ofTown)
        // a part of a town names a group that is mostly in that town, not one with a few of its stations
        const mostly = 2 * ofTown.length >= group.length
        const part = mostly && closestWithin(partsOf.get(key) ?? [], middle, Math.max(reachKm, PART_NEAR_KM))
        return part
          ? // a part whose name is nearest to none of the town's stations still speaks for those of the group
            { name: part.name, weight: Math.max(1, partWeight.get(part.key) ?? 0), spots: [part], part }
          : { name, weight, spots: [middle], farEnd: true }
      })
      return { spot, group, lowest, namings }
    })
    .sort(cheapestFirst)

  const areas: AreaPrice[] = []
  /** the bubble of each named part, and the groups that got none */
  const ofPart = new Map<string, AreaPrice>()
  const quiet: typeof groups = []
  const keep = ({ group, lowest }: (typeof groups)[number], { name, weight, spots, part }: Naming) => {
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
      weight,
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
