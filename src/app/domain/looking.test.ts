import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import type { Choices, Looking, RankingShown } from './looking'
import { placeName, reachOf, show, signsOf } from './looking'
import type { Place } from './places'

const choices: Choices = {
  fuel: 'R',
  fillLitres: 50,
  consumption: 8,
  consumptionMode: 'average',
  consumptionSplit: null,
  radiusKm: null,
  detourCounted: 'roundTrip',
}
const near = station('near', 0.001, 150)
const cheap = station('cheap', 0.01, 147)
const dear = station('dear', 0.002, 155)
const dieselOnly = station('dieselOnly', 0.003, undefined, { others: { D: 190 } })
const stations = [near, cheap, dear, dieselOnly]
const place: Place = { name: 'Brossard', ...HERE, bounds: [-73.6, 45.4, -73.4, 45.6] }

const atPosition = (referenceId: string | null = null): Looking => ({ at: 'position', position: HERE, referenceId })
const atPlace = (startId: string | null = null): Looking => ({ at: 'place', place, startId })
const ranking = (looking: Looking, with_: Partial<Choices> = {}) => {
  const shown = show(stations, looking, { ...choices, ...with_ })
  expect(shown.kind).toBe('ranking')
  return shown as RankingShown
}
const ids = (shown: RankingShown) => shown.cards.map((ranked) => ranked.station.id)

describe('nothing to show', () => {
  it('before the person says where to look', () => {
    expect(show(stations, { at: 'nowhere' }, choices)).toEqual({ kind: 'nothing' })
  })
  it('while the stations are loading', () => {
    expect(show([], atPosition(), choices)).toEqual({ kind: 'nothing' })
  })
  it('when nobody sells the fuel', () => {
    expect(show([near], atPosition(), { ...choices, fuel: 'D' })).toEqual({ kind: 'nothing' })
  })
})

describe('with a position', () => {
  it('ranks from the position, against the closest station', () => {
    const shown = ranking(atPosition())
    expect(shown.start).toBe(HERE)
    expect(shown.reference.station).toBe(near)
    expect(shown.referencePicked).toBe(false)
    expect(shown.best.station).toBe(cheap)
  })

  it('gives the best fill-up the first card and leaves the default reference where it ranks', () => {
    const shown = ranking(atPosition())
    expect(ids(shown)).toEqual(['cheap', 'near', 'dear'])
    expect(shown.cards[0]).toBe(shown.best)
    expect(shown.cards[1]).toBe(shown.reference)
  })

  it('puts a reference the person picked in front', () => {
    const shown = ranking(atPosition('dear'))
    expect(shown.referencePicked).toBe(true)
    expect(ids(shown)).toEqual(['dear', 'cheap', 'near'])
    expect(shown.cards[0]).toBe(shown.reference)
  })

  it('goes back to the closest station when the picked reference does not sell the fuel', () => {
    const shown = ranking(atPosition('near'), { fuel: 'D' })
    expect(shown.reference.station).toBe(dieselOnly)
    expect(shown.referencePicked).toBe(false)
  })

  it('adds the reference as a last card when it is not among the best', () => {
    const many = Array.from({ length: 14 }, (_, i) => station(`s${i}`, 0.002 + i * 0.0001, 140))
    const shown = show([near, ...many], atPosition(), choices) as RankingShown
    expect(shown.cards).toHaveLength(13)
    expect(shown.cards.at(-1)).toBe(shown.reference)
    expect(shown.reference.station).toBe(near)
  })
})

describe('with a place chosen by hand', () => {
  it('first gives an overview: the stations around, lowest posted price first, nothing ranked', () => {
    const shown = show(stations, atPlace(), choices)
    expect(shown).toMatchObject({ kind: 'overview', place })
    expect(shown.kind === 'overview' && shown.stations.map((s) => s.id)).toEqual(['cheap', 'near', 'dear'])
  })

  it('ranks from the station tapped there, which is also the reference', () => {
    const shown = ranking(atPlace('dear'))
    expect(shown.start).toBe(dear)
    expect(shown.reference.station).toBe(dear)
    expect(shown.referencePicked).toBe(true)
    expect(shown.reference.km).toBe(0)
  })

  it('is back to the overview when that station does not sell the chosen fuel', () => {
    expect(show(stations, atPlace('near'), { ...choices, fuel: 'D' }).kind).toBe('overview')
  })
})

describe('solid signs on the map', () => {
  it('go to the stations that have a card', () => {
    expect(signsOf(ranking(atPosition('dear'))).map((s) => s.id)).toEqual(['dear', 'cheap', 'near'])
  })
  it('go to the cheapest few in an overview', () => {
    const many = Array.from({ length: 12 }, (_, i) => station(`s${i}`, 0.001, 140 + i))
    expect(signsOf(show(many, atPlace(), choices)).map((s) => s.id)).toEqual([
      's0',
      's1',
      's2',
      's3',
      's4',
      's5',
      's6',
      's7',
    ])
  })
  it('go to the station looked at in an overview as well, when it is not among the cheapest few', () => {
    const many = Array.from({ length: 12 }, (_, i) => station(`s${i}`, 0.001, 140 + i))
    const overview = show(many, atPlace(), choices)
    expect(signsOf(overview, 's10').map((s) => s.id)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's10'])
    // one of the cheapest few, or a station that is not listed, changes nothing
    expect(signsOf(overview, 's3')).toEqual(signsOf(overview))
    expect(signsOf(overview, 'elsewhere')).toEqual(signsOf(overview))
  })
  it('go to nobody when nothing is shown', () => {
    expect(signsOf({ kind: 'nothing' })).toEqual([])
  })
})

describe('the name of where the person is looking', () => {
  it('is their position, the place, or a question', () => {
    expect(placeName(atPosition())).toBe('Ma position')
    expect(placeName(atPlace())).toBe('Brossard')
    expect(placeName({ at: 'nowhere' })).toBe('Où ?')
  })
})

describe('how far road distances are needed', () => {
  const five = [1, 2, 3, 4, 5].map((n) => station(`s${n}`, n / 100, 150))
  it('as far as the ranking compares stations: in Auto, 10 km with five stations that close', () => {
    expect(reachOf(five, atPosition(), choices)).toBe(10)
    expect(reachOf(five, atPlace(), choices)).toBe(10)
  })
  it('wider when the road distances leave fewer than five within 10 km: the ranking then reaches 25 km', () => {
    const byId = new Map(five.map((s, i) => [s.id, { km: i < 2 ? 2 : 15, highwayKm: 0 }]))
    expect(reachOf(five, atPosition(), choices, { from: HERE, byId })).toBe(25)
    expect(reachOf(five, atPosition(), choices)).toBe(10)
  })
  it('out to a picked reference that may be within reach by road, though not by its estimate', () => {
    // 45 km in a straight line: ≈ 58,5 km by the estimate, past the 50 km a reference can be; by road, maybe not
    const picked = station('picked', 45 / 111.2, 140)
    expect(reachOf([...five, picked], atPosition('picked'), choices)).toBeGreaterThanOrEqual(45)
    // measured: 49 km by road, within reach, and compared as far as its own area goes
    const byId = new Map([
      ...five.map((s) => [s.id, { km: 3, highwayKm: 0 }] as const),
      ['picked', { km: 49, highwayKm: 40 }],
    ])
    expect(reachOf([...five, picked], atPosition('picked'), choices, { from: HERE, byId })).toBe(50)
    // 55 km in a straight line: past the limit whatever the road
    const far = station('far', 55 / 111.2, 140)
    expect(reachOf([...five, far], atPosition('far'), choices)).toBe(10)
  })
})
