import { expect, it } from 'vitest'
import { station } from '../testing/stations'
import { tripStops } from './tripStops'
import type { Choices } from './looking'

const choices: Choices = {
  fuel: 'R',
  fillLitres: 50,
  consumptionMode: 'split',
  consumption: 8,
  consumptionSplit: { city: 10, highway: 6 },
  detourCounted: 'roundTrip',
  radiusKm: 5,
}
const stations = [
  station('fast', 0, 150),
  station('deal', 0, 147),
  station('cheap', 0, 146),
  station('diesel', 0, undefined, { others: { D: 130 } }),
]
const leg = (km: number, highwayKm = km, minutes = km) => ({ km, highwayKm, minutes })
const trip = {
  direct: leg(100),
  path: [],
  stops: [
    { id: 'fast', to: leg(5), onward: leg(95) },
    { id: 'deal', to: leg(42, 40), onward: leg(60) },
    { id: 'cheap', to: leg(51, 50), onward: leg(58, 50) },
    { id: 'diesel', to: leg(3), onward: leg(97) },
  ],
}

it('prices both legs once and ranks savings against the fastest eligible stop', () => {
  const result = tripStops(trip, stations, choices, 10, 100)!
  expect(result.reference.station.id).toBe('fast')
  expect(result.list.map((o) => o.station.id)).toEqual(['deal', 'cheap', 'fast'])
  expect(result.list[0]).toMatchObject({ priceCents: 150, detourCents: 30, realCents: 120, extraKm: 2, minutes: 2 })
})
it('applies range up to the pump and time to the full detour, including the limits', () => {
  expect(tripStops(trip, stations, choices, 2, 42)?.list).toHaveLength(2)
  expect(tripStops(trip, stations, choices, 1, 100)?.list).toHaveLength(1)
  expect(tripStops(trip, stations, choices, 10, 41)?.list).toHaveLength(1)
  expect(tripStops(trip, stations, choices, 10, 4)).toBeNull()
})

it('uses the earlier pump on a tied route despite fractional minutes', () => {
  const tied = {
    direct: leg(10.1),
    path: [],
    stops: [
      { id: 'deal', to: leg(9), onward: leg(1.1) },
      { id: 'fast', to: leg(1.3), onward: leg(8.8) },
    ],
  }
  const result = tripStops(tied, stations, choices, 0, 100)!
  expect(result.reference.station.id).toBe('fast')
  expect(result.list).toHaveLength(2)
})
