import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import { around, townsWithStations } from './places'

describe('the stations around a place', () => {
  it('are those within reach that sell the fuel, lowest posted price first', () => {
    const stations = [
      station('b', 0.002, 152),
      station('a', 0.01, 149),
      station('tooFar', 0.4, 120),
      station('dieselOnly', 0.001, undefined, { others: { D: 190 } }),
    ]
    expect(around(stations, HERE, 'R', 10).map((s) => s.id)).toEqual(['a', 'b'])
  })
})

describe('towns that have a station', () => {
  const stations = [
    station('a', 0.01, 150, { address: '1 rue A, Brossard' }),
    station('b', 0.03, 150, { address: '2 rue B, BROSSARD' }),
    station('c', 0.02, 150, { address: '3 rue C, Brossard' }),
    station('d', 0.2, 150, { address: '4 rue D, Chambly' }),
    station('e', 0.3, 150, { address: 'sans ville' }),
  ]
  const towns = townsWithStations(stations)

  it('come biggest first, however the Régie wrote their name', () => {
    expect(towns.map((t) => [t.name, t.stations])).toEqual([
      ['Brossard', 3],
      ['Chambly', 1],
    ])
  })

  it('sit on their middle station and span all of them', () => {
    const [brossard] = towns
    expect(brossard.lat).toBeCloseTo(HERE.lat + 0.02, 5)
    expect(brossard.bounds).toEqual([HERE.lon, HERE.lat + 0.01, HERE.lon, HERE.lat + 0.03])
  })
})
