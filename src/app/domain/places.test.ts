import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import type { Place } from './places'
import { around, townsWithStations } from './places'

describe('the stations of an overview', () => {
  const place: Place = { name: 'Ici', ...HERE, bounds: [HERE.lon - 0.01, HERE.lat, HERE.lon + 0.01, HERE.lat + 0.02] }
  const stations = [
    station('b', 0.002, 152),
    station('a', 0.01, 149),
    station('tooFar', 0.4, 120),
    station('dieselOnly', 0.001, undefined, { others: { D: 190 } }),
  ]

  it('are those within reach of the place that sell the fuel, lowest posted price first', () => {
    expect(around(stations, place, 'R', 10).map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('include every station the map of the place shows, however far from its middle', () => {
    expect(around(stations, place, 'R', 0.5).map((s) => s.id)).toEqual(['a', 'b'])
    const narrow: Place = { ...place, bounds: [HERE.lon, HERE.lat, HERE.lon, HERE.lat + 0.005] }
    expect(around(stations, narrow, 'R', 0.5).map((s) => s.id)).toEqual(['b'])
  })
})

describe('towns that have a station', () => {
  const stations = [
    station('a', 0.01, 150, { address: '1 rue A, Brossard', region: 'Montérégie' }),
    station('b', 0.03, 150, { address: '2 rue B, BROSSARD', region: 'Montérégie' }),
    station('c', 0.02, 150, { address: '3 rue C, CP 12, Brossard', region: 'Montérégie' }),
    station('d', 0.2, 150, { address: '4 rue D, Saint-Isidore', region: 'Montérégie' }),
    station('e', 3, 150, { address: '5 rue E, Saint-Isidore', region: 'Chaudière-Appalaches' }),
    station('f', 0.3, 150, { address: 'sans ville', region: 'Montérégie' }),
  ]
  const towns = townsWithStations(stations)

  it('come biggest first, however the Régie wrote their address', () => {
    expect(towns.map((t) => [t.name, t.stations])).toEqual([
      ['Brossard', 3],
      ['Saint-Isidore', 1],
      ['Saint-Isidore', 1],
    ])
  })

  it('stay apart when two of them share a name in different regions', () => {
    expect(towns.filter((t) => t.name === 'Saint-Isidore').map((t) => t.region)).toEqual([
      'Montérégie',
      'Chaudière-Appalaches',
    ])
  })

  it('sit in the middle of their stations and span all of them', () => {
    const [brossard] = towns
    expect(brossard.lat).toBeCloseTo(HERE.lat + 0.02, 5)
    expect(brossard.bounds).toEqual([HERE.lon, HERE.lat + 0.01, HERE.lon, HERE.lat + 0.03])
  })
})
