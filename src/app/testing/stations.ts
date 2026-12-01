// Made-up stations for the tests.
import type { Fuel, Point, Station } from '../domain/station'

/** Where the tests stand. About 0.0127° of latitude is 1.41 km in a straight line, 1.84 km "by road". */
export const HERE: Point = { lat: 45.5, lon: -73.5 }

/** A station `north` degrees north of HERE, selling regular at `regular` cents (not at all when left out). */
export function station(
  id: string,
  north: number,
  regular?: number,
  more: Partial<Station> & { others?: Partial<Record<Fuel, number>> } = {},
): Station {
  const { others, ...fields } = more
  return {
    id,
    name: id,
    brand: null,
    address: '',
    region: '',
    lat: HERE.lat + north,
    lon: HERE.lon,
    prices: { ...(regular == null ? {} : { R: regular }), ...others },
    changedAt: {},
    ...fields,
  }
}
