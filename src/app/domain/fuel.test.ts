import { describe, expect, it } from 'vitest'
import { averageOf, consumptionOf, litres, splitAverage } from './fuel'

describe('consumption in town and on the highway', () => {
  it('is worked out from the average as for a regular car: 1.32 times more in town, averaging back to it', () => {
    const { city, highway } = splitAverage(8)
    expect(city).toBeCloseTo(8.98, 2)
    expect(highway).toBeCloseTo(6.8, 2)
    expect(city / highway).toBeCloseTo(1.32, 5)
    expect(averageOf({ city, highway })).toBeCloseTo(8, 10)
  })

  it("is the person's own pair when they set one (a hybrid burns less in town)", () => {
    const use = consumptionOf({ consumption: 4.8, consumptionSplit: { city: 4.5, highway: 5.2 } })
    expect(use).toEqual({ average: 4.8, city: 4.5, highway: 5.2 })
  })
})

describe('the litres a trip burns', () => {
  const use = consumptionOf({ consumption: 8, consumptionSplit: null })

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
