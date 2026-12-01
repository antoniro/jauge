// Places the person can choose to look at by hand. Terms: GLOSSARY.md.
import { roadKm } from './ranking'
import type { Fuel, Point, Station } from './station'
import { townOf } from './station'

/** West, south, east, north. */
export type Bounds = [number, number, number, number]

export interface Place extends Point {
  name: string
  /** what the map shows of it */
  bounds: Bounds
}

/** A town, with how many stations it has. */
export interface Town extends Place {
  stations: number
}

/** The middle value: unlike the average, one stray station cannot drag it away. */
export const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

/** Every town that has a station, biggest first, placed on its middle station. Stands in for a real place search. */
export function townsWithStations(stations: Station[]): Town[] {
  const byTown = new Map<string, Station[]>()
  for (const s of stations) {
    const town = townOf(s)
    if (!town) continue
    const group = byTown.get(town)
    if (group) group.push(s)
    else byTown.set(town, [s])
  }
  return [...byTown]
    .map(([name, group]) => {
      const lats = group.map((s) => s.lat)
      const lons = group.map((s) => s.lon)
      const bounds: Bounds = [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
      return { name, stations: group.length, lat: middle(lats), lon: middle(lons), bounds }
    })
    .sort((a, b) => b.stations - a.stations)
}

/** The stations around a place that sell a fuel, lowest posted price first: the list of an overview. */
export function around(stations: Station[], place: Point, fuel: Fuel, reachKm: number): Station[] {
  return stations
    .filter((s) => s.prices[fuel] != null && roadKm(place, s) <= reachKm)
    .sort((a, b) => a.prices[fuel]! - b.prices[fuel]! || roadKm(place, a) - roadKm(place, b))
}
