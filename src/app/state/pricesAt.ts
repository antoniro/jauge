// When the prices on screen date from, for whatever counts time against them: a stale price is counted to then, so
// that prices shown late are not all marked stale.
import { createContext, useContext } from 'react'
import type { Fuel, Station } from '../domain/station'
import { stalePriceDays } from '../domain/station'

/** When the prices on screen date from (milliseconds); 0 while there are none. */
export const PricesAt = createContext(0)

/** How many days a station's price for a fuel has not changed, when it is stale; null otherwise. For a whole list. */
export function useStaleDays() {
  const pricesAt = useContext(PricesAt)
  return (station: Station, fuel: Fuel) => (pricesAt ? stalePriceDays(station, fuel, pricesAt) : null)
}

/** The same, for one station. */
export const useStalePrice = (station: Station, fuel: Fuel) => useStaleDays()(station, fuel)
