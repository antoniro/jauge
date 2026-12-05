import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import type { RankInput } from './ranking'
import type { Station } from './station'
import { betterOption, fillCents, rank, referenceVerdict, estimatedKm, toCents, tooFarToDriveFor } from './ranking'

const base = { from: HERE, fuel: 'R' as const, fillLitres: 50, consumption: 8, radiusKm: null, referenceId: null }
const ranked = (input: Partial<RankInput> & Pick<RankInput, 'stations'>) => rank({ ...base, ...input })!
const ids = (input: Partial<RankInput> & Pick<RankInput, 'stations'>) => ranked(input).list.map((r) => r.station.id)

describe('distance', () => {
  it('is the straight line times 1.3', () => {
    expect(estimatedKm(HERE, { lat: 45.5 + 0.01, lon: -73.5 })).toBeCloseTo(1.112 * 1.3, 2)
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
    const extra = (estimatedKm(HERE, cheapFar) - estimatedKm(HERE, near)) * 2
    expect(far.extraKm).toBeCloseTo(extra, 5)
    expect(far.detourCents).toBe(Math.round(((extra * 8) / 100) * 150)) // litres burned, at the reference's price
    expect(far.realCents).toBe(150 - far.detourCents)
  })

  it('counts the detour one way for someone on their way somewhere, and says so', () => {
    const both = ranked({ stations: [near, cheapFar] })
    const once = ranked({ stations: [near, cheapFar], detourCounted: 'oneWay' })
    expect(both.detourCounted).toBe('roundTrip')
    expect(once.detourCounted).toBe('oneWay')
    const far = (r: typeof once) => r.list.find((x) => x.station.id === 'cheapFar')!
    expect(far(once).extraKm).toBeCloseTo(far(both).extraKm / 2, 10)
    expect(far(once).detourCents).toBe(toCents((far(both).extraKm / 2) * (8 / 100) * 150))
    expect(far(once).priceCents).toBe(far(both).priceCents)
    expect(far(once).realCents).toBe(far(once).priceCents - far(once).detourCents)
  })

  it('makes a farther station worth it sooner when counted one way', () => {
    // 2 cents cheaper on 50 L saves 1,00 $; 6 km farther at 8 L/100 km and 150 ¢ costs 0,72 $ each way
    const sixKm = station('sixKm', 0.001 + 6 / 1.3 / 111.2, 148)
    expect(ids({ stations: [near, sixKm] })[0]).toBe('near')
    expect(ids({ stations: [near, sixKm], detourCounted: 'oneWay' })[0]).toBe('sixKm')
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
    const fewerKm = (estimatedKm(HERE, costco) - estimatedKm(HERE, onTheWay)) * 2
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
    expect(other.extraKm).toBeCloseTo(estimatedKm(costco, onTheWay) * 2, 10)
    expect(other.detourCents).toBeGreaterThan(0)
    expect(other.realCents).toBe(-50 - other.detourCents)
    expect(betterOption({ list, reference, radiusKm: 25, detourCounted: 'roundTrip' })).toBeNull()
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

describe('the stations compared with a picked or distant reference', () => {
  /** a station about `km` road km north of HERE */
  const at = (id: string, km: number, price: number) => station(id, km / 144.55, price)
  const town = [0.5, 1, 1.5, 2, 2.5].map((km, i) => at(`t${i}`, km, 150))

  it('take in every station no farther than a reference picked beyond the radius', () => {
    // like Costco Sainte-Foy (13,5 km) hidden behind a picked Costco Lévis (23,2 km)
    const lévis = at('lévis', 23.2, 139.9)
    const sainteFoy = at('sainteFoy', 13.5, 139.9)
    const ranking = ranked({ stations: [...town, sainteFoy, lévis], referenceId: 'lévis' })
    expect(ranking.list.map((r) => r.station.id)).toContain('sainteFoy')
    expect(betterOption(ranking)?.station.id).toBe('sainteFoy')
    expect(ranking.radiusKm).toBe(34) // 23,2 km, and the 10 km around it
  })

  it('and the stations around that reference, a little past it', () => {
    const picked = at('picked', 8, 150)
    const past = at('past', 11, 140)
    const ids = ranked({ stations: [...town, picked, past], referenceId: 'picked', radiusKm: 5 }).list.map(
      (r) => r.station.id,
    )
    expect(ids).toContain('past')
  })

  it('with a radius set to 5 km and a reference at 7,6 km, the stations in between are compared', () => {
    const between = at('between', 6.5, 145)
    const ranking = ranked({ stations: [...town, between, at('picked', 7.6, 150)], referenceId: 'picked', radiusKm: 5 })
    expect(ranking.list.map((r) => r.station.id)).toContain('between')
    expect(ranking.radiusKm).toBe(13) // 7,6 km, and 5 around it
  })

  it('in the countryside, reach past a closest station beyond the radius', () => {
    const closest = at('closest', 30, 150)
    const cheaper = at('cheaper', 35, 140)
    const ranking = ranked({ stations: [closest, cheaper] })
    expect(ranking.reference.station.id).toBe('closest')
    expect(ranking.list.map((r) => r.station.id)).toEqual(['cheaper', 'closest'])
    expect(ranking.radiusKm).toBe(Math.ceil(ranking.reference.km + 25)) // 30 km and 25 around it
  })

  it('in the countryside, reach past a closest station even beyond 50 km', () => {
    // like 47.26, -71.86: the closest station 51,1 km away, a Saint-Raymond one at 52,4 km saving 4,67 $
    const closest = at('closest', 51.1, 150)
    const saintRaymond = at('saintRaymond', 52.4, 139.9)
    const ranking = ranked({ stations: [closest, saintRaymond] })
    expect(ranking.reference.station.id).toBe('closest')
    expect(ranking.list.map((r) => r.station.id)).toEqual(['saintRaymond', 'closest'])
    expect(ranking.radiusKm).toBe(77) // 51,1 km and 25 around it
  })

  it('a reference picked more than 50 km away is not one: the closest station is', () => {
    // like a Québec City station tapped from downtown Montreal: a station 2,7 km away was credited with 82,34 $
    const across = at('across', 300, 150)
    const near = at('near', 2.7, 150)
    const ranking = ranked({ stations: [...town, near, across], referenceId: 'across' })
    expect(ranking.reference.station.id).toBe('t0')
    expect(ranking.list.every((r) => r.detourCents >= 0)).toBe(true) // no driving credited at all
    expect(ranking.list.map((r) => r.station.id)).not.toContain('across')
  })

  it('a reference picked up to 50 km away is one, and the stations around it are compared up to 50 km', () => {
    const at45 = at('at45', 45, 150)
    const at48 = at('at48', 48, 140)
    const at52 = at('at52', 52, 130)
    const ranking = ranked({ stations: [...town, at48, at52, at45], referenceId: 'at45' })
    expect(ranking.reference.station.id).toBe('at45')
    expect(ranking.list.map((r) => r.station.id)).toContain('at48')
    // past 50 km a station is too far to drive for: it is not compared, so it gets no card to pick it from
    expect(ranking.list.map((r) => r.station.id)).not.toContain('at52')
    expect(ranking.radiusKm).toBe(50)
  })

  it('in the countryside, every station the closest one compares can be the reference', () => {
    // at 47.26, -71.86: the closest station 51,13 km away, an Eko at 76,31 km in its list (which reaches 77 km)
    const closest = at('closest', 51.13, 150)
    const eko = at('eko', 76.31, 140)
    const stations = [closest, eko]
    const ranking = ranked({ stations })
    expect(ranking.radiusKm).toBe(77)
    expect(ranking.list.map((r) => r.station.id)).toContain('eko')
    expect(tooFarToDriveFor(HERE, eko, { stations, fuel: 'R', radiusKm: null })).toBe(false)
  })

  it('a far picked reference compares no station past the limit', () => {
    // at 47.26, -71.86, picking a station 75,22 km away compared a Costco at 84,14 km, itself too far to pick
    const closest = at('closest', 51.13, 150)
    const picked = at('picked', 75.22, 150)
    const costco = at('costco', 84.14, 130)
    const stations = [closest, picked, costco]
    const ranking = ranked({ stations, referenceId: 'picked' })
    expect(ranking.reference.station.id).toBe('picked')
    expect(ranking.radiusKm).toBe(77)
    expect(ranking.list.map((r) => r.station.id)).not.toContain('costco')
    expect(ranked({ stations, referenceId: 'picked', keepId: 'costco' }).kept).toBeUndefined()
  })

  it('in the countryside, a reference can be picked as far as the closest station plus the search radius', () => {
    // at 47.26, -71.86 the closest station is 51,1 km away: Saint-Raymond at 52,4 km is a reference like it
    const closest = at('closest', 51.1, 150)
    const saintRaymond = at('saintRaymond', 52.4, 149.9)
    const beyond = at('beyond', 77.3, 130) // past 51,1 km and the 25 km around it, in whole km
    const stations = [closest, saintRaymond, beyond]
    expect(ranked({ stations, referenceId: 'saintRaymond' }).reference.station.id).toBe('saintRaymond')
    expect(ranked({ stations, referenceId: 'beyond' }).reference.station.id).toBe('closest')
  })

  it('a reference is ignored exactly where tapping it would make it the starting point instead', () => {
    const around = (stations: Station[]) => ({ stations, fuel: 'R' as const, radiusKm: null })
    for (const [closestKm, from, to] of [
      [1, 49.9, 50.1],
      [51.1, 76.9, 77.1],
    ]) {
      for (let km = from; km <= to; km += 0.01) {
        const stations = [...(closestKm < 10 ? town : []), at('closest', closestKm, 150), at('picked', km, 140)]
        const picked = ranked({ stations, referenceId: 'picked' }).reference.station.id === 'picked'
        expect(picked).toBe(!tooFarToDriveFor(HERE, stations.at(-1)!, around(stations)))
      }
    }
  })

  it('stay as they were for the closest station, and from a starting point', () => {
    expect(ranked({ stations: [...town, at('far', 17, 140)] }).radiusKm).toBe(10)
    const start = town[2]
    expect(ranked({ stations: [...town, at('far', 17, 140)], from: start, referenceId: start.id }).radiusKm).toBe(10)
  })

  it('list every station selling the fuel within the distance they report', () => {
    const scattered = Array.from({ length: 40 }, (_, i) => at(`s${i}`, (i * 37) % 61, 140 + (i % 7)))
    for (const referenceId of [null, 's3', 's11', 's20']) {
      const ranking = ranked({ stations: scattered, referenceId })
      const within = scattered.filter((s) => estimatedKm(HERE, s) <= ranking.radiusKm).map((s) => s.id)
      expect(ranking.list.map((r) => r.station.id).sort()).toEqual(
        [...new Set([...within, ranking.reference.station.id])].sort(),
      )
    }
  })
})

describe('a station kept beyond the area', () => {
  const near = station('near', 0.001, 150)
  const far = station('far', 0.3, 140) // about 43 km

  it('is compared with the reference, outside the list', () => {
    const ranking = ranked({ stations: [near, far], radiusKm: 10, keepId: 'far' })
    expect(ranking.list.map((r) => r.station.id)).toEqual(['near'])
    expect(ranking.kept?.station.id).toBe('far')
    expect(ranking.kept?.priceCents).toBe(500)
    expect(ranking.kept?.isReference).toBe(false)
  })

  it('is not needed for a station already in the list', () => {
    expect(ranked({ stations: [near, far], radiusKm: 50, keepId: 'far' }).kept).toBeUndefined()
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

describe('reference verdict', () => {
  // two stations at the same road distance so priceCents is the whole real saving, down to the cent
  const ref = station('ref', 0.01, 150)
  const sameSpot = (price: number) => {
    const other = station('other', 0.01, price)
    const roads = {
      from: HERE,
      byId: new Map([
        ['ref', { km: 1, highwayKm: 0 }],
        ['other', { km: 1, highwayKm: 0 }],
      ]),
    }
    return ranked({ stations: [ref, other], fillLitres: 50, roads })
  }

  it('is "none" at 0 cents, when nothing saves more, or when the reference is alone', () => {
    const equal = sameSpot(150)
    expect(equal.list.find((r) => r.station.id === 'other')!.realCents).toBe(0)
    expect(referenceVerdict(equal)).toEqual({ kind: 'none', station: null })

    const dearer = sameSpot(155)
    expect(referenceVerdict(dearer)).toEqual({ kind: 'none', station: null })

    const alone = ranked({ stations: [ref] })
    expect(referenceVerdict(alone)).toEqual({ kind: 'none', station: null })
  })

  it('is "close" from 1 to 49 cents inclusive, pointing to that slightly cheaper station', () => {
    // 0,02 ¢/L on 50 L = 1 ¢; 0,98 ¢/L on 50 L = 49 ¢
    const oneCent = sameSpot(149.98)
    expect(oneCent.list[0].realCents).toBe(1)
    expect(referenceVerdict(oneCent)).toEqual({ kind: 'close', station: oneCent.list[0] })

    const fortyNine = sameSpot(149.02)
    expect(fortyNine.list[0].realCents).toBe(49)
    expect(referenceVerdict(fortyNine)).toEqual({ kind: 'close', station: fortyNine.list[0] })
  })

  it('is "better" from 50 cents up, pointing to the best fill-up', () => {
    // 1,0 ¢/L on 50 L = 50 ¢
    const fifty = sameSpot(149)
    expect(fifty.list[0].realCents).toBe(50)
    expect(referenceVerdict(fifty)).toEqual({ kind: 'better', station: fifty.list[0] })
  })

  it('decides on whole rounded cents so sub-cent differences never leave a gap or overlap', () => {
    // 0,4 ¢ rounds to 0 ¢ -> 'none'; 0,5 ¢ rounds to 1 ¢ -> 'close' (on 10 L: 0,04 ¢/L and 0,05 ¢/L)
    const roads = {
      from: HERE,
      byId: new Map([
        ['ref', { km: 1, highwayKm: 0 }],
        ['other', { km: 1, highwayKm: 0 }],
      ]),
    }
    const underHalf = ranked({ stations: [ref, station('other', 0.01, 149.96)], fillLitres: 10, roads })
    expect(underHalf.list.find((r) => r.station.id === 'other')!.realCents).toBe(0)
    expect(referenceVerdict(underHalf)).toEqual({ kind: 'none', station: null })

    const halfCent = ranked({ stations: [ref, station('other', 0.01, 149.95)], fillLitres: 10, roads })
    expect(halfCent.list[0].realCents).toBe(1)
    expect(referenceVerdict(halfCent)).toEqual({ kind: 'close', station: halfCent.list[0] })

    // 49,4 ¢ rounds to 49 ¢ -> 'close'; 49,5 ¢ rounds to 50 ¢ -> 'better'
    const underFifty = ranked({ stations: [ref, station('other', 0.01, 145.06)], fillLitres: 10, roads })
    expect(underFifty.list[0].realCents).toBe(49)
    expect(referenceVerdict(underFifty)).toEqual({ kind: 'close', station: underFifty.list[0] })

    const halfToFifty = ranked({ stations: [ref, station('other', 0.01, 145.05)], fillLitres: 10, roads })
    expect(halfToFifty.list[0].realCents).toBe(50)
    expect(referenceVerdict(halfToFifty)).toEqual({ kind: 'better', station: halfToFifty.list[0] })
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

  it('a fill-up that comes to half a cent costs the cent above, not the one below', () => {
    expect(fillCents(130.7, 45)).toBe(5882) // 58,815 $ is written 58,82 $
    expect(fillCents(133.1, 50)).toBe(6655)
    expect(fillCents(141.9, 45)).toBe(6386) // 63,855 $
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

  it('a few metres of driving still count: 47 m there and back is 2 cents, so a 50-cent saving is 48', () => {
    // like two stations 75 m apart in Lévis: 25 L of super at 20 L/100 km, 2 cents a litre cheaper
    const ref = station('ref', 0.001, undefined, { others: { S: 185.9 } })
    const next = station('next', 0.001 + 0.000163, undefined, { others: { S: 183.9 } }) // about 23,5 m farther
    const ranking = ranked({ stations: [ref, next], fuel: 'S', fillLitres: 25, consumption: 20 })
    const r = ranking.list.find((x) => x.station.id === 'next')!
    expect(r.extraKm).toBeCloseTo(0.047, 3)
    expect([r.priceCents, r.detourCents, r.realCents]).toEqual([50, 2, 48])
    expect(betterOption(ranking)).toBeNull() // not worth mentioning: under 50 cents
    expect(referenceVerdict(ranking)).toEqual({ kind: 'close', station: r }) // 48 cents: "Bon choix"
  })
})

describe('road distances', () => {
  const near = station('near', 0.01, 150) // straight line 1,1 km, estimated 1,45 km
  const across = station('across', 0.03, 140) // straight line 3,3 km, estimated 4,3 km: across a river
  const byRoad = (km: Record<string, [number, number]>, from = HERE) => ({
    from,
    byId: new Map(Object.entries(km).map(([id, [all, highway]]) => [id, { km: all, highwayKm: highway }])),
  })

  it('replace the estimate when they were measured from the starting point, and carry no "≈"', () => {
    const roads = byRoad({ near: [1.6, 0], across: [21.7, 15] })
    const { list } = ranked({ stations: [near, across], roads, radiusKm: 25 })
    const far = list.find((r) => r.station.id === 'across')!
    expect(far.km).toBe(21.7)
    expect(far.estimated).toBe(false)
    expect(far.extraEstimated).toBe(false)
    expect(far.extraKm).toBeCloseTo((21.7 - 1.6) * 2, 10)
  })

  it('are ignored from any other point: distances there are estimated until measured', () => {
    const roads = byRoad({ near: [1.6, 0], across: [21.7, 15] }, { lat: HERE.lat + 0.002, lon: HERE.lon })
    const { list } = ranked({ stations: [near, across], roads, radiusKm: 25 })
    expect(list.every((r) => r.estimated)).toBe(true)
    expect(list.find((r) => r.station.id === 'across')!.km).toBeCloseTo(estimatedKm(HERE, across), 10)
  })

  it('leave the estimate, with its "≈", for a station they could not reach', () => {
    const { list } = ranked({ stations: [near, across], roads: byRoad({ near: [1.6, 0] }) })
    const far = list.find((r) => r.station.id === 'across')!
    expect(far.estimated).toBe(true)
    expect(far.extraEstimated).toBe(true)
    expect(list.find((r) => r.station.id === 'near')!.estimated).toBe(false)
  })

  it('decide the search radius: a station 3,3 km away in a straight line but 21,7 km by road is not within 10 km', () => {
    expect(ids({ stations: [near, across], radiusKm: 10 })).toContain('across')
    expect(
      ids({ stations: [near, across], radiusKm: 10, roads: byRoad({ near: [1.6, 0], across: [21.7, 15] }) }),
    ).not.toContain('across')
  })

  it('decide which station is the closest, the default reference', () => {
    const roads = byRoad({ near: [6, 0], across: [4, 1] })
    expect(ranked({ stations: [near, across], roads }).reference.station.id).toBe('across')
  })

  it('cost the detour by road type: highway kilometres burn less than town ones', () => {
    // 10 km more there and back by road; on the highway it costs less than in town
    const inTown = ranked({ stations: [near, across], roads: byRoad({ near: [1, 0], across: [6, 0] }) })
    const byHighway = ranked({ stations: [near, across], roads: byRoad({ near: [1, 0], across: [6, 5] }) })
    const detour = (r: typeof inTown) => r.list.find((x) => x.station.id === 'across')!.detourCents
    // 8 L/100 km on average is 8,98 in town and 6,80 on the highway; 10 km there and back at 150 cents a litre
    expect(detour(inTown)).toBe(Math.round(((10 * 8.9796) / 100) * 150))
    expect(detour(byHighway)).toBe(Math.round(((10 * 6.8027) / 100) * 150))
  })

  it("use the person's own town and highway consumption when they set it", () => {
    const roads = byRoad({ near: [1, 0], across: [6, 5] })
    const hybrid = ranked({
      stations: [near, across],
      roads,
      consumption: 8,
      consumptionMode: 'split',
      consumptionSplit: { city: 4.5, highway: 5.2 },
    })
    expect(hybrid.list.find((x) => x.station.id === 'across')!.detourCents).toBe(Math.round(((10 * 5.2) / 100) * 150))
  })

  it('use only the mode in use: the average, even with a pair kept for later', () => {
    const roads = byRoad({ near: [1, 0], across: [6, 5] })
    const averaged = ranked({
      stations: [near, across],
      roads,
      consumption: 8,
      consumptionMode: 'average',
      consumptionSplit: { city: 4.5, highway: 5.2 },
    })
    expect(averaged.list.find((x) => x.station.id === 'across')!.detourCents).toBe(
      Math.round(((10 * 6.8027) / 100) * 150),
    )
  })

  it('decide how far a reference can be picked', () => {
    const far = station('far', 0.3, 150) // 43 km estimated
    const around = { stations: [near, far], fuel: 'R' as const, radiusKm: null }
    expect(tooFarToDriveFor(HERE, far, around)).toBe(false)
    expect(tooFarToDriveFor(HERE, far, { ...around, roads: byRoad({ near: [1, 0], far: [62, 50] }) })).toBe(true)
  })
})
