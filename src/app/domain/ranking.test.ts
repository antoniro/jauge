import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import type { RankInput } from './ranking'
import { betterOption, rank, roadKm, toCents } from './ranking'

const base = { from: HERE, fuel: 'R' as const, fillLitres: 50, consumption: 8, radiusKm: null, referenceId: null }
const ranked = (input: Partial<RankInput> & Pick<RankInput, 'stations'>) => rank({ ...base, ...input })!
const ids = (input: Partial<RankInput> & Pick<RankInput, 'stations'>) => ranked(input).list.map((r) => r.station.id)

describe('distance', () => {
  it('is the straight line times 1.3', () => {
    expect(roadKm(HERE, { lat: 45.5 + 0.01, lon: -73.5 })).toBeCloseTo(1.112 * 1.3, 2)
  })
})

describe('ranking by real savings', () => {
  const near = station('near', 0.001, 150)
  const cheapFar = station('cheapFar', 0.01, 147)
  const dear = station('dear', 0.002, 155)

  it('takes the closest station selling the fuel as the reference', () => {
    const noRegular = station('noRegular', 0.0001, undefined, { others: { D: 190 } })
    const { reference } = ranked({ stations: [cheapFar, near, dear, noRegular] })
    expect(reference.station.id).toBe('near')
    expect(reference.realCents).toBe(0)
    expect(reference.isReference).toBe(true)
  })

  it('counts the price saving on the fill minus the detour there and back', () => {
    const far = ranked({ stations: [near, cheapFar] }).list.find((r) => r.station.id === 'cheapFar')!
    expect(far.priceCents).toBe(150) // 3 cents on 50 L
    const extra = (roadKm(HERE, cheapFar) - roadKm(HERE, near)) * 2
    expect(far.extraKm).toBeCloseTo(extra, 5)
    expect(far.detourCents).toBe(Math.round(((extra * 8) / 100) * 150)) // litres burned, at the reference's price
    expect(far.realCents).toBe(150 - far.detourCents)
  })

  it('puts the highest real savings first and lets them go negative', () => {
    const { list } = ranked({ stations: [near, cheapFar, dear] })
    expect(list.map((r) => r.station.id)).toEqual(['cheapFar', 'near', 'dear'])
    expect(list[2].realCents).toBeLessThan(0)
  })

  it('a far cheap station can lose to the detour', () => {
    const tooFar = station('tooFar', 0.08, 149) // 1 cent cheaper, about 11.5 km away
    const { list } = ranked({ stations: [near, tooFar], radiusKm: 25 })
    expect(list.find((r) => r.station.id === 'tooFar')!.realCents).toBeLessThan(0)
  })

  it('compares with the reference the person picked', () => {
    const { list, reference } = ranked({ stations: [near, cheapFar, dear], referenceId: 'dear' })
    expect(reference.station.id).toBe('dear')
    const closer = list.find((r) => r.station.id === 'near')!
    expect(closer.priceCents).toBe(250)
    expect(closer.detourCents).toBeLessThan(0) // it is closer than the reference: less driving
  })

  it('keeps a picked reference in the list even outside the radius', () => {
    const away = station('away', 0.3, 140)
    expect(ids({ stations: [near, dear, away], referenceId: 'away', radiusKm: 5 })).toContain('away')
  })

  it('has nothing to rank when nobody sells the fuel', () => {
    expect(rank({ ...base, fuel: 'D', stations: [near] })).toBeNull()
  })
})

describe('a station closer than the reference', () => {
  // the person picked a cheap station far away; a slightly dearer one is on the way there
  const costco = station('costco', 0.12, 148.9) // about 17 km
  const onTheWay = station('onTheWay', 0.04, 149.9) // about 6 km
  const stations = [onTheWay, costco]

  it('is credited with the driving it saves, there and back', () => {
    const { list } = ranked({ stations, referenceId: 'costco' })
    const closer = list.find((r) => r.station.id === 'onTheWay')!
    const fewerKm = (roadKm(HERE, costco) - roadKm(HERE, onTheWay)) * 2
    expect(closer.extraKm).toBeCloseTo(-fewerKm, 5)
    expect(closer.detourCents).toBe(-Math.round(((fewerKm * 8) / 100) * 148.9)) // litres not burned, at the reference's price
    expect(closer.priceCents).toBe(-50) // 1 cent more on 50 L
    expect(closer.realCents).toBe(-50 - closer.detourCents)
  })

  it('comes out cheaper overall, and the reference points to it', () => {
    const ranking = ranked({ stations, referenceId: 'costco' })
    expect(ranking.list.map((r) => r.station.id)).toEqual(['onTheWay', 'costco'])
    expect(ranking.list[0].realCents).toBeGreaterThan(200)
    expect(betterOption(ranking)?.station.id).toBe('onTheWay')
  })

  it('never happens with the closest station as the reference', () => {
    const { list, reference } = ranked({ stations: [...stations, station('dear', 0.05, 155)] })
    expect(reference.station.id).toBe('onTheWay')
    for (const r of list) {
      expect(r.extraKm).toBeCloseTo((r.km - reference.km) * 2, 10)
      expect(r.extraKm).toBeGreaterThanOrEqual(0)
      expect(r.detourCents).toBeGreaterThanOrEqual(0)
    }
    expect(list.map((r) => r.station.id)).toEqual(['onTheWay', 'costco', 'dear'])
  })

  it('never happens from a starting point, which is the reference itself', () => {
    const { list, reference } = ranked({ stations, from: costco, referenceId: 'costco' })
    expect(reference.km).toBe(0)
    const other = list.find((r) => r.station.id === 'onTheWay')!
    expect(other.extraKm).toBeCloseTo(roadKm(costco, onTheWay) * 2, 10)
    expect(other.detourCents).toBeGreaterThan(0)
    expect(other.realCents).toBe(-50 - other.detourCents)
    expect(betterOption({ list, reference, radiusKm: 25 })).toBeNull()
  })
})

describe('the search radius', () => {
  const near = station('near', 0.001, 150)
  const far = station('far', 0.12, 150) // about 17 km
  const many = [0.001, 0.002, 0.003, 0.004, 0.005].map((north, i) => station(`s${i}`, north, 150))

  it('is 10 km when that finds five stations or more', () => {
    const { radiusKm, list } = ranked({ stations: [...many, far] })
    expect(radiusKm).toBe(10)
    expect(list).toHaveLength(5)
  })

  it('widens to 25 km when fewer than five are found', () => {
    const { radiusKm, list } = ranked({ stations: [near, far] })
    expect(radiusKm).toBe(25)
    expect(list).toHaveLength(2)
  })

  it('is never widened when the person set it', () => {
    const { radiusKm, list } = ranked({ stations: [near, far], radiusKm: 10 })
    expect(radiusKm).toBe(10)
    expect(list).toHaveLength(1)
  })
})

describe('better option', () => {
  const reference = station('ref', 0.001, 150)
  it('is the best fill-up when it beats the reference by 50 cents or more', () => {
    expect(betterOption(ranked({ stations: [reference, station('good', 0.002, 147)] }))?.station.id).toBe('good')
  })
  it('is decided on the amount as written: 0,496 $ is written −0,50 $, so it counts', () => {
    // 2 cents cheaper on 50 L is 1 $, minus about 50,4 cents of driving
    const good = station('good', 0.001 + 0.014527, 148)
    const ranking = ranked({ stations: [reference, good] })
    expect(ranking.list[0].realCents).toBe(50)
    expect(betterOption(ranking)?.station.id).toBe('good')
  })
  it('is nothing when the gain is small or the reference is already the best', () => {
    expect(betterOption(ranked({ stations: [reference, station('meh', 0.002, 149.5)] }))).toBeNull()
    expect(betterOption(ranked({ stations: [reference, station('dear', 0.002, 155)] }))).toBeNull()
  })
})

describe('amounts in whole cents', () => {
  it('round half a cent away from zero, the same way for a gain and a loss', () => {
    expect(toCents(22.5)).toBe(23)
    expect(toCents(-22.5)).toBe(-23)
    expect(toCents(4.4999999999)).toBe(5) // 0,1 cent a litre on 45 L, computed with floating-point noise
    expect(toCents(0.4)).toBe(0)
    expect(Object.is(toCents(-0.4), 0)).toBe(true) // never a negative zero
  })

  it('a price difference of a tenth of a cent on 45 L is 4,5 cents, written 0,05 $', () => {
    const a = station('a', 0.001, 150)
    const b = station('b', 0.001, 149.9)
    const { list } = ranked({ stations: [a, b], fillLitres: 45, referenceId: 'a' })
    expect(list.find((r) => r.station.id === 'b')!.priceCents).toBe(5)
  })

  it('the price line and the detour line add up to the amount, as rounded', () => {
    const near = station('near', 0.001, 150)
    for (let north = 0.002; north < 0.1; north += 0.0037) {
      for (const litres of [10, 45, 55, 65, 120]) {
        const other = station('other', north, 149.7)
        const r = ranked({ stations: [near, other], fillLitres: litres, radiusKm: 50 }).list.find(
          (x) => x.station.id === 'other',
        )!
        expect(r.realCents).toBe(r.priceCents - r.detourCents)
        expect(Number.isInteger(r.priceCents) && Number.isInteger(r.detourCents)).toBe(true)
      }
    }
  })

  it('a station that saves under half a cent is not the best fill-up: it saves 0,00 $, like the reference', () => {
    // 1 cent cheaper on 50 L is 50 cents, minus a detour of about 49,6 cents: 0,4 cents, written 0,00 $
    const near = station('near', 0.001, 150)
    const extraKm = 0.496 / ((8 / 100) * 1.5) / 2 // the km that cost 49,6 cents, there and back
    const almost = station('almost', 0.001 + extraKm / 1.3 / 111.2, 149)
    const ranking = ranked({ stations: [almost, near] })
    const r = ranking.list.find((x) => x.station.id === 'almost')!
    expect(r.realCents).toBe(0)
    expect(ranking.list[0].station.id).toBe('near')
    expect(ranking.list[0].isReference).toBe(true)
  })

  it('on equal cents the picked reference comes before a closer station', () => {
    const picked = station('picked', 0.004, 150)
    // about 0,83 km less driving there and back: 10 cents saved, and 1 cent dearer on 10 L: 10 cents more
    const closer = station('closer', 0.004 - 0.002882, 151)
    const ranking = ranked({ stations: [closer, picked], referenceId: 'picked', fillLitres: 10 })
    const c = ranking.list.find((x) => x.station.id === 'closer')!
    expect([c.priceCents, c.detourCents, c.realCents]).toEqual([-10, -10, 0])
    expect(ranking.list[0].station.id).toBe('picked')
  })

  it('under 50 m, a distance counts as none, so "0,0 km" never comes with an amount', () => {
    const a = station('a', 0.001, 150)
    const b = station('b', 0.001 + 0.00015, 150) // about 22 m farther: 0,04 km there and back
    const r = ranked({ stations: [a, b], consumption: 20 }).list.find((x) => x.station.id === 'b')!
    expect(r.extraKm).toBe(0)
    expect(r.detourCents).toBe(0)
  })
})
