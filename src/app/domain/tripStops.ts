import type { Trip } from '../roads/trip'
import { consumptionOf, litres } from './fuel'
import type { Choices } from './looking'
import { toCents } from './ranking'
import type { Station } from './station'

/** Compare complete drives. The normal nearby search radius and return-trip setting do not apply. */
export function tripStops(trip: Trip, stations: Station[], choices: Choices, maxMinutes: number, rangeKm: number) {
  const byId = new Map(stations.map((s) => [s.id, s]))
  const use = consumptionOf(choices)
  const options = trip.stops.flatMap(({ id, to, onward, path }) => {
    const station = byId.get(id)
    const price = station?.prices[choices.fuel]
    // Use whole milliseconds so splitting an identical drive at different pumps cannot break a tie.
    const extra = to.minutes + onward.minutes - trip.direct.minutes
    const minutes = Math.max(0, Math.round(extra * 60_000)) / 60_000
    if (!station || price == null || minutes > maxMinutes || to.km > rangeKm) return []
    return [
      {
        station,
        price,
        minutes,
        km: to.km,
        extraKm: to.km + onward.km - trip.direct.km,
        burned: litres(to, use) + litres(onward, use),
        path,
      },
    ]
  })
  // On an equal detour, use the first station the driver reaches.
  options.sort((a, b) => a.minutes - b.minutes || a.km - b.km)
  const reference = options[0]
  if (!reference) return null
  const list = options
    .map((option) => {
      const priceCents = toCents((reference.price - option.price) * choices.fillLitres)
      const detourCents = toCents((option.burned - reference.burned) * reference.price)
      return { ...option, priceCents, detourCents, realCents: priceCents - detourCents }
    })
    .sort((a, b) => b.realCents - a.realCents)
  return { reference, list }
}
