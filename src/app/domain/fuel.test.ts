import { describe, expect, it } from 'vitest'
import type { ConsumptionSet } from './fuel'
import { averageChosen, averageOf, consumptionOf, litres, splitAverage, switchedTo } from './fuel'

describe('consumption in town and on the highway', () => {
  it('is worked out from the average as for a regular car: 1.32 times more in town, averaging back to it', () => {
    const { city, highway } = splitAverage(8)
    expect(city).toBeCloseTo(8.98, 2)
    expect(highway).toBeCloseTo(6.8, 2)
    expect(city / highway).toBeCloseTo(1.32, 5)
    expect(averageOf({ city, highway })).toBeCloseTo(8, 10)
  })

  it("is the person's own pair when they use it (a hybrid burns less in town), averaged from it", () => {
    const use = consumptionOf({
      consumption: 8,
      consumptionMode: 'split',
      consumptionSplit: { city: 4.5, highway: 5.2 },
    })
    expect(use).toEqual({ average: averageOf({ city: 4.5, highway: 5.2 }), city: 4.5, highway: 5.2 })
  })

  it('is worked out from the average when the average is in use, a pair kept for later left aside', () => {
    const use = consumptionOf({
      consumption: 8,
      consumptionMode: 'average',
      consumptionSplit: { city: 4.5, highway: 5.2 },
    })
    expect(use).toEqual({ average: 8, ...splitAverage(8) })
  })
})

describe('switching between the average and the town and highway pair', () => {
  const hybrid = { city: 4.5, highway: 5.2 }
  const apply = (set: ConsumptionSet, mode: ConsumptionSet['consumptionMode']) => ({ ...set, ...switchedTo(mode, set) })

  it('fills the pair in from the average, as for a regular car, the first time', () => {
    const first = apply({ consumption: 8, consumptionMode: 'average', consumptionSplit: null }, 'split')
    expect(first).toEqual({ consumption: 8, consumptionMode: 'split', consumptionSplit: splitAverage(8) })
  })

  it('keeps it within what the settings allow', () => {
    const first = switchedTo('split', { consumption: 3, consumptionMode: 'average', consumptionSplit: null }, (n) =>
      Math.max(3, n),
    )
    expect(first.consumptionSplit!.highway).toBe(3)
  })

  it('keeps both, back and forth: the pair stays a hybrid, the average stays its own number', () => {
    const own: ConsumptionSet = { consumption: 7, consumptionMode: 'split', consumptionSplit: hybrid }
    const back = apply(own, 'average')
    expect(back).toEqual({ consumption: 7, consumptionMode: 'average', consumptionSplit: hybrid })
    expect(consumptionOf(back).average).toBe(7)
    const again = apply(back, 'split')
    expect(again).toEqual(own)
    expect(consumptionOf(again)).toMatchObject(hybrid)
  })

  it('a car picture sets the average and uses it, the pair left as the person set it', () => {
    const own: ConsumptionSet = { consumption: 7, consumptionMode: 'split', consumptionSplit: hybrid }
    const car = { ...own, ...averageChosen(11) }
    expect(car).toEqual({ consumption: 11, consumptionMode: 'average', consumptionSplit: hybrid })
    expect(apply(car, 'split').consumptionSplit).toEqual(hybrid)
  })
})

describe('the litres a trip burns', () => {
  const use = consumptionOf({ consumption: 8, consumptionMode: 'average', consumptionSplit: null })

  it('counts town and highway kilometres at their own consumption', () => {
    expect(litres({ km: 10, highwayKm: 6 }, use)).toBeCloseTo((4 * 8.98 + 6 * 6.8) / 100, 2)
  })

  it('burns the average on an estimated distance, whose roads are not known', () => {
    expect(litres({ km: 10, highwayKm: null }, use)).toBeCloseTo(0.8, 10)
  })

  it('burns the average on a trip that is 55 % town and 45 % highway', () => {
    expect(litres({ km: 100, highwayKm: 45 }, use)).toBeCloseTo(8, 10)
  })
})
