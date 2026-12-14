// Places the person can choose to look at by hand. Terms: GLOSSARY.md.
import { estimatedKm } from './ranking'
import type { Fuel, Point, Station } from './station'
import { sameName, townKey, townName, townOf } from './station'
import { TOWN_PARTS } from './townParts'

/** West, south, east, north. */
export type Bounds = [number, number, number, number]

export interface Place extends Point {
  name: string
  /** what the map shows of it */
  bounds: Bounds
}

export interface Town extends Place {
  /** its administrative region: two towns can share a name */
  region: string
  /** how many stations it has */
  stations: number
}

export interface TownPart extends Place {
  /** the town this borough or neighbourhood belongs to (nearest town with stations) */
  parent: string
}

/** Normalizes accents, case, spaces/hyphens, and "St-"/"Ste-" abbreviations so "st hubert" matches "Saint-Hubert". */
export const placeMatchKey = (text: string) => sameName(text).replace(/(^|-)st(e?)-/g, '$1saint$2-')

/** Named boroughs and sectors (Saint-Hubert, Verdun, Limoilou…), skipping any already listed as a town. */
export function townPartPlaces(towns: Town[]): TownPart[] {
  const townNames = new Set(towns.map((t) => sameName(t.name)))
  return TOWN_PARTS.filter((part) => !townNames.has(sameName(part.name))).map((part) => {
    let closest: Town | undefined
    let bestKm = 25
    for (const town of towns) {
      const km = estimatedKm(part, town)
      if (km < bestKm) {
        bestKm = km
        closest = town
      }
    }
    return {
      name: part.name,
      parent: closest?.name ?? '',
      lat: part.lat,
      lon: part.lon,
      bounds: [part.lon - 0.03, part.lat - 0.02, part.lon + 0.03, part.lat + 0.02],
    }
  })
}

/** The middle value: unlike the average, one stray station cannot drag it away. */
export const middle = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]

/** Every town that has a station, biggest first. Stands in for a real place search. */
export function townsWithStations(stations: Station[]): Town[] {
  const groups = new Map<string, Station[]>()
  for (const s of stations) {
    if (!townOf(s)) continue
    const key = townKey(s)
    const group = groups.get(key)
    if (group) group.push(s)
    else groups.set(key, [s])
  }
  return [...groups.values()]
    .map((group): Town => {
      const lats = group.map((s) => s.lat)
      const lons = group.map((s) => s.lon)
      return {
        name: townName(group),
        region: group[0].region,
        stations: group.length,
        // in the middle of its stations
        lat: middle(lats),
        lon: middle(lons),
        bounds: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
      }
    })
    .sort((a, b) => b.stations - a.stations)
}

/** The town a station is in, as the place search gives it; the station's own spot when its address names none. */
export function townAround(stations: Station[], station: Station): Place {
  const name = townOf(station)
  const ofTown = name ? stations.filter((s) => townKey(s) === townKey(station)) : []
  return (
    townsWithStations(ofTown)[0] ?? {
      name: name || station.name,
      lat: station.lat,
      lon: station.lon,
      bounds: [station.lon, station.lat, station.lon, station.lat],
    }
  )
}

const inside = ([west, south, east, north]: Bounds, p: Point) =>
  p.lon >= west && p.lon <= east && p.lat >= south && p.lat <= north

/**
 * The stations of an overview: those selling the fuel that the map of the place shows, and any other within
 * reach of its middle, lowest posted price first.
 */
export function around(stations: Station[], place: Place, fuel: Fuel, reachKm: number): Station[] {
  return stations
    .filter((s) => s.prices[fuel] != null && (inside(place.bounds, s) || estimatedKm(place, s) <= reachKm))
    .sort((a, b) => a.prices[fuel]! - b.prices[fuel]! || estimatedKm(place, a) - estimatedKm(place, b))
}
