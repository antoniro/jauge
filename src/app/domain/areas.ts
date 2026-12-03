// Area prices: the lowest posted price among the stations of one area, shown on the map when it is zoomed out.
import type { Bounds } from './places'
import { middle } from './places'
import { straightKm } from './ranking'
import type { Fuel, Point, Station } from './station'
import { townOf } from './station'

export interface AreaPrice extends Point {
  /** tells one bubble from another: the same for as long as it sits at the same spot under the same name */
  key: string
  name: string
  /** the station with the lowest posted price in the area */
  lowest: Station
  price: number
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
const boundsOf = (group: Station[]): Bounds => {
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
      return { key: name, name, lowest, price: lowest.prices[fuel]!, ...middleOf(group), bounds: boundsOf(group) }
    })
}

/** A neighbourhood name, as the map labels it. */
export interface PlaceLabel extends Point {
  key: string
  name: string
}

/** A bubble's stations are about this close to each other on screen, in px, whatever the zoom. */
const REACH_PX = 48
/** Two bubbles with the name of the same town are at least this many reaches apart: about 200 px on screen. */
const SAME_NAME_APART = 4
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

/**
 * One price per town, or per part of a big town: the stations selling the fuel, in groups no wider than
 * `reachKm` around one spot, each with its lowest price.
 *
 * A group is named after the town of its cheapest station (the last part of its address) and sits in the middle
 * of that town's stations, so the name, the bubble and the price are all at the same place. Inside a big town
 * that several groups share, a neighbourhood name the map writes close to the cheapest station (`neighbourhoods`)
 * says it better than the town: the bubble then takes that name and sits on it.
 *
 * Not every part of a big town gets a bubble under the town's name: only the cheapest one for a good way around
 * (`SAME_NAME_APART`), so the name is not written all over the town with a higher price each time.
 *
 * Whatever names it, the cheapest station is never farther than `reachKm` from the bubble.
 */
export function townPrices(
  stations: Station[],
  fuel: Fuel,
  reachKm: number,
  neighbourhoods: PlaceLabel[] = [],
): AreaPrice[] {
  const selling = stations.filter((s) => s.prices[fuel] != null)
  const closestTo = (at: Point, group: Station[]) =>
    group.reduce((a, b) => (straightKm(at, b) < straightKm(at, a) ? b : a))

  // towns: the middle of each one's stations, and the station closest to it (its heart)
  const townKey = (s: Station) => `${townOf(s)}|${s.region}`
  const towns = new Map(
    sortedByKey(grouped(selling, townKey)).map(([key, group]) => {
      const at = middleOf(group)
      return [key, { at, heart: closestTo(at, group), size: group.length }]
    }),
  )

  // The spots the groups form around are at least `reachKm` apart. The hearts of the towns come first, biggest
  // town first, so a town is cut in two only when it is wider than a bubble reaches; what is left over (the far
  // ends of a big town) gathers around its cheapest stations.
  const spots = new Nearby<Station>(reachKm)
  const hearts = [...towns.values()].sort((a, b) => b.size - a.size).map((town) => town.heart)
  const byPrice = selling.toSorted((a, b) => a.prices[fuel]! - b.prices[fuel]! || (a.id < b.id ? -1 : 1))
  for (const station of [...hearts, ...byPrice]) if (!spots.nearest(station, reachKm)) spots.add(station)
  const groups = [...grouped(selling, (s) => spots.nearest(s, reachKm)!.id)].map(([spot, group]) => {
    return { spot, group, lowest: lowestOf(group, fuel) }
  })
  // the cheapest group has the first pick of a neighbourhood name
  groups.sort((a, b) => a.lowest.prices[fuel]! - b.lowest.prices[fuel]! || (a.spot < b.spot ? -1 : 1))

  const names = new Nearby<PlaceLabel>(reachKm)
  for (const label of neighbourhoods) names.add(label)
  const named = new Set<string>()

  /** the bubbles kept so far for each town, cheapest first */
  const kept = new Map<string, AreaPrice[]>()
  const areas: AreaPrice[] = []
  for (const { group, lowest } of groups) {
    const key = townKey(lowest)
    const town = towns.get(key)!
    const area = (name: string, at: Point): AreaPrice => ({
      key: `${name}@${at.lat.toFixed(4)},${at.lon.toFixed(4)}`,
      name,
      lat: at.lat,
      lon: at.lon,
      lowest,
      price: lowest.prices[fuel]!,
      bounds: boundsOf(group),
    })
    const keep = (bubble: AreaPrice) => {
      areas.push(bubble)
      const others = kept.get(key)
      if (others) others.push(bubble)
      else kept.set(key, [bubble])
    }
    const ofTown = group.filter((s) => townKey(s) === key)
    // only part of a big town: the neighbourhood, when the map names one close by that no cheaper group took
    if (ofTown.length < town.size) {
      const label = names.nearest(lowest, reachKm)
      if (label && !named.has(label.key)) {
        named.add(label.key)
        keep(area(label.name, label))
        continue
      }
    }
    // the middle of the town, or of what the group holds of it; when even that is too far from the cheapest
    // station (a town stretched along a road), the station itself
    const middleOfTown = group.includes(town.heart) ? town.at : middleOf(ofTown)
    const at = straightKm(middleOfTown, lowest) <= reachKm ? middleOfTown : lowest
    // a town's name is not repeated all over it: a part with no name of its own keeps quiet next to a cheaper one
    if (kept.get(key)?.some((cheaper) => straightKm(cheaper, at) <= SAME_NAME_APART * reachKm)) continue
    keep(area(townOf(lowest) || lowest.name, at))
  }
  return areas
}
