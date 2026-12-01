// Area prices: the lowest posted price among the stations of one area, shown on the map when it is zoomed out.
import { middle } from './places'
import type { Fuel, Point, Station } from './station'

export interface AreaPrice extends Point {
  name: string
  /** the station with the lowest posted price in the area */
  lowest: Station
  price: number
}

/** Fewer stations than this do not speak for a whole administrative region. */
const REGION_MIN_STATIONS = 5

/** Groups the stations selling a fuel by the area each belongs to (`areaOf` says which, or null for none). */
function byArea(stations: Station[], fuel: Fuel, areaOf: (station: Station) => string | null) {
  const groups = new Map<string, Station[]>()
  for (const station of stations) {
    if (station.prices[fuel] == null) continue
    const area = areaOf(station)
    if (area == null) continue
    const group = groups.get(area)
    if (group) group.push(station)
    else groups.set(area, [station])
  }
  return groups
}

const lowestOf = (group: Station[], fuel: Fuel) => group.reduce((a, b) => (b.prices[fuel]! < a.prices[fuel]! ? b : a))

/** One price per administrative region, placed in the middle of the region's stations. */
export function regionPrices(stations: Station[], fuel: Fuel): AreaPrice[] {
  return [...byArea(stations, fuel, (s) => s.region)]
    .filter(([, group]) => group.length >= REGION_MIN_STATIONS)
    .map(([name, group]) => {
      const lowest = lowestOf(group, fuel)
      const lat = middle(group.map((s) => s.lat))
      const lon = middle(group.map((s) => s.lon))
      return { name, lowest, price: lowest.prices[fuel]!, lat, lon }
    })
}

/** A town or neighbourhood name, as the map labels it. */
export interface PlaceLabel extends Point {
  key: string
  name: string
}

/**
 * One price per place name: each station counts for the label `labelOf` gives it (null: for none).
 * The price sits on the label, since that is where the eye looks for the place.
 */
export function placePrices(
  stations: Station[],
  fuel: Fuel,
  labelOf: (station: Station) => PlaceLabel | null,
): Map<string, AreaPrice> {
  const labels = new Map<string, PlaceLabel>()
  const groups = byArea(stations, fuel, (station) => {
    const label = labelOf(station)
    if (label) labels.set(label.key, label)
    return label?.key ?? null
  })
  const prices = new Map<string, AreaPrice>()
  for (const [key, group] of groups) {
    const { name, lat, lon } = labels.get(key)!
    const lowest = lowestOf(group, fuel)
    prices.set(key, { name, lat, lon, lowest, price: lowest.prices[fuel]! })
  }
  return prices
}
