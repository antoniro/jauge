// The mark of a stale price: a clock and how many days the price has not changed ("4 j"), at the end of the line
// under the station's name, on a card as in a list row.
import { stalePriceWords } from '../domain/format'
import type { Fuel, Station } from '../domain/station'
import { useStalePrice } from '../state/pricesAt'
import { IconClock } from './icons'

export function StalePrice({ station, fuel }: { station: Station; fuel: Fuel }) {
  const days = useStalePrice(station, fuel)
  if (days == null) return null
  return (
    <span className="stale-price" title={stalePriceWords(days)}>
      <IconClock />
      <span aria-hidden>{days} j</span>
      <span className="unseen">{stalePriceWords(days)}</span>
    </span>
  )
}
