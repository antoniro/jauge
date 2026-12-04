// What the driving costs in fuel: the car's consumption in town and on the highway, and the litres a trip burns.
// Terms: GLOSSARY.md. Why the split: docs/adr/0009-fuel-by-road-type.md.

/** Litres per 100 km in town and on the highway. */
export interface CityHighway {
  city: number
  highway: number
}

/** What the person set: one average, and, if they gave it, their car's own pair (a hybrid uses less in town). */
export interface ConsumptionSet {
  /** litres per 100 km, on average */
  consumption: number
  /** null: worked out from the average, as for a regular car */
  consumptionSplit: CityHighway | null
}

/**
 * Natural Resources Canada's combined rating is 55 % city and 45 % highway, and so is the average the person sets.
 */
export const CITY_SHARE = 0.55
/**
 * How much more a regular car burns in town than on the highway: the median of the 2025 Natural Resources Canada
 * ratings, 1.32 over 669 models (1.31 over 576 in 2026). The few that burn less in town (hybrids) are left out:
 * they are why the person can set the pair themselves.
 */
export const CITY_OVER_HIGHWAY = 1.32

/** The pair a regular car with this average has: 8 L/100 km is 8,98 in town and 6,80 on the highway. */
export function splitAverage(average: number): CityHighway {
  const highway = average / (CITY_SHARE * CITY_OVER_HIGHWAY + (1 - CITY_SHARE))
  return { city: highway * CITY_OVER_HIGHWAY, highway }
}

/** The average of a pair, weighted as Natural Resources Canada's combined rating. */
export const averageOf = ({ city, highway }: CityHighway) => CITY_SHARE * city + (1 - CITY_SHARE) * highway

/** The consumption a ranking uses: the average, and the pair (the person's own, or worked out from the average). */
export interface Consumption extends CityHighway {
  average: number
}
export function consumptionOf({ consumption, consumptionSplit }: ConsumptionSet): Consumption {
  return { average: consumption, ...(consumptionSplit ?? splitAverage(consumption)) }
}

/** A trip's length, and how much of it is highway driving; null when only an estimate of the length is known. */
export interface Trip {
  km: number
  highwayKm: number | null
}

/**
 * The litres a trip burns. Road distances know which part is highway; an estimated distance does not, and burns
 * the average.
 */
export function litres({ km, highwayKm }: Trip, use: Consumption) {
  if (highwayKm == null) return (km * use.average) / 100
  return ((km - highwayKm) * use.city + highwayKm * use.highway) / 100
}
