// When the prices on screen date from, for whatever counts time against them: a stale price is counted to then, so
// that prices shown late are not all marked stale.
import { createContext, useContext } from 'react'
import type { Fuel, Station } from '../domain/station'
import { stalePriceDays } from '../domain/station'

/** When the prices on screen date from (milliseconds); 0 while there are none. */
export const PricesAt = createContext(0)

/** The days a station's price for this fuel has not changed, when it is stale; null otherwise. */
export function useStalePrice(station: Station, fuel: Fuel) {
  const pricesAt = useContext(PricesAt)
  return pricesAt ? stalePriceDays(station, fuel, pricesAt) : null
}
