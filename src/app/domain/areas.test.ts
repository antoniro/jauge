import { describe, expect, it } from 'vitest'
import fixture from '../../../e2e/fixtures/stations.json'
import { station } from '../testing/stations'
import type { AreaPrice, PlaceLabel } from './areas'
import {
  minWeightAt,
  oneOfEachName,
  outranks,
  reachKmAt,
  regionPrices,
  townPrices,
  weightiestFirst,
  winsOver,
} from './areas'
import { straightKm } from './ranking'
import type { Station } from './station'
import { townOf } from './station'
import { TOWN_PARTS } from './townParts'

describe('one price per administrative region', () => {
  const estrie = [150, 148, 152, 149, 151].map((price, i) => station(`e${i}`, i * 0.1, price, { region: 'Estrie' }))
  const small = [140, 141].map((price, i) => station(`m${i}`, 1 + i, price, { region: 'Mauricie' }))
  const prices = regionPrices(
    [...estrie, ...small, station('d', 0, undefined, { region: 'Estrie', others: { D: 100 } })],
    'R',
  )

  it('is its lowest posted price for the fuel', () => {
    expect(prices).toHaveLength(1)
    expect(prices[0]).toMatchObject({ name: 'Estrie', price: 148, lowest: estrie[1] })
  })
  it('sits on the middle station', () => {
    expect(prices[0].lat).toBeCloseTo(estrie[2].lat, 5)
  })
  it('leaves out regions with too few stations to speak for them', () => {
    expect(prices.some((p) => p.name === 'Mauricie')).toBe(false)
  })
})

/** A station at (lat, lon) in a town, selling regular at `price`. */
const at = (id: string, lat: number, lon: number, price: number, town: string): Station => ({
  ...station(id, 0, price, { address: `1 rue Principale, ${town}`, region: 'Montérégie' }),
  lat,
  lon,
})

describe('one price per town', () => {
  // Chambly and Marieville are 15 km apart, Carignan is 3 km from Chambly
  const chambly = [at('c1', 45.45, -73.29, 150, 'Chambly'), at('c2', 45.452, -73.288, 147, 'Chambly')]
  const chamblyMore = at('c3', 45.448, -73.292, 152, 'Chambly')
  const carignan = at('k1', 45.455, -73.33, 144, 'Carignan')
  const marieville = [at('m1', 45.433, -73.166, 155, 'Marieville'), at('m2', 45.435, -73.164, 153, 'Marieville')]
  const stations = [...chambly, chamblyMore, carignan, ...marieville]

  it('is the lowest posted price of the town, in the middle of its stations', () => {
    const prices = townPrices([...chambly, chamblyMore, ...marieville], 'R', 5)
    expect(prices).toHaveLength(2)
    expect(prices.find((p) => p.name === 'Chambly')).toMatchObject({ price: 147, lowest: chambly[1], lat: 45.45 })
    expect(prices.find((p) => p.name === 'Marieville')).toMatchObject({ price: 153, lowest: marieville[1] })
  })

  it('leaves out stations that do not sell the fuel', () => {
    const diesel = { ...at('d', 45.45, -73.29, 0, 'Chambly'), prices: { D: 100 } }
    expect(townPrices([...chambly, diesel], 'R', 5)).toMatchObject([{ price: 147 }])
  })

  it('from further out, towns close together share a bubble, named after the town with the most stations', () => {
    const [together, alone] = townPrices(stations, 'R', 5).sort((a, b) => a.price - b.price)
    // the cheapest station is in Carignan, but the bubble is Chambly's: the bigger town, in the middle of its stations
    expect(together).toMatchObject({ name: 'Chambly', price: 144, lowest: carignan, lat: 45.45, stations: 4 })
    expect(alone).toMatchObject({ name: 'Marieville', price: 153, stations: 2 })
  })

  it('from even further out, a whole countryside shares one', () => {
    expect(townPrices(stations, 'R', 20)).toMatchObject([{ name: 'Chambly', price: 144, stations: 6 }])
  })

  it('of two towns with as many stations in it, the bigger one names the bubble', () => {
    // two stations of each together, and Chambly has a third one out of reach
    const carignanToo = at('k2', 45.456, -73.331, 149, 'Carignan')
    const far = at('c4', 45.6, -73.29, 150, 'Chambly')
    const prices = townPrices([...chambly, carignan, carignanToo, far], 'R', 5)
    // and it speaks for that one too: the town's name is not written again for it
    expect(prices).toMatchObject([{ name: 'Chambly', lowest: carignan, stations: 5 }])
  })

  it('a town that only has a few stations at the far end of a bubble does not name it', () => {
    // one station of Chambly, far from the rest of the town, beside Carignan's only one
    const far = [at('c4', 45.6, -73.29, 150, 'Chambly'), at('c5', 45.61, -73.29, 150, 'Chambly')]
    const prices = townPrices([chambly[0], carignan, ...far], 'R', 5)
    expect(prices.find((p) => p.lowest === carignan)).toMatchObject({ name: 'Carignan' })
  })

  it('is one town however its stations spell it', () => {
    const shouted = at('c9', 45.451, -73.291, 140, 'CHAMBLY')
    expect(townPrices([...chambly, shouted], 'R', 5)).toMatchObject([{ name: 'Chambly', price: 140, stations: 3 }])
  })

  describe('a town wider than a bubble reaches', () => {
    // one long street: a station every 2 km, the cheapest ones at the south end
    const street = (length: number, town = 'Longueuil') =>
      Array.from({ length }, (_, i) => at(`s${i}`, 45.4 + i * 0.018, -73.5, 150 + i, town))

    it('has its name in the middle of its stations, and not again beside it at a higher price', () => {
      const stations = street(9).map((s, i) => ({ ...s, prices: { R: 150 + Math.abs(i - 4) } }))
      const prices = townPrices(stations, 'R', 3)
      expect(prices).toMatchObject([{ name: 'Longueuil', price: 150, lat: stations[4].lat }])
    })

    it('has it again where a far end is cheaper, or too far for the first bubble to say anything of it', () => {
      const prices = townPrices(street(41), 'R', 3)
      const [middle, ...ends] = prices.sort((a, b) => Math.abs(a.lat - 45.76) - Math.abs(b.lat - 45.76))
      expect(middle).toMatchObject({ name: 'Longueuil', lat: 45.4 + 20 * 0.018 })
      expect(prices.every((p) => p.name === 'Longueuil')).toBe(true)
      // each end weighs as much as the whole town: it is the town people see named
      expect(prices.every((p) => p.weight === 41)).toBe(true)
      // the cheap south end has its own bubble
      expect(ends.some((p) => p.price === 150)).toBe(true)
      // going north it gets dearer: the name is only written again a long way from a cheaper one
      for (const end of ends.filter((p) => p.lat > middle.lat)) {
        const cheaper = prices.filter((p) => p.price < end.price)
        expect(Math.min(...cheaper.map((p) => straightKm(p, end)))).toBeGreaterThan(8 * 3)
      }
    })

    describe('with named parts', () => {
      const montreal = street(9, 'Montréal')
      const rosemont: PlaceLabel = { key: 'r', name: 'Rosemont', lat: montreal[7].lat + 0.004, lon: -73.5 }
      const verdun: PlaceLabel = { key: 'v', name: 'Verdun', lat: montreal[1].lat, lon: -73.51 }
      const prices = townPrices(montreal, 'R', 3, [rosemont, verdun])
      const named = (name: string) => prices.filter((p) => p.name === name)

      it('keeps the name of the town for the middle of it', () => {
        expect(named('Montréal')).toMatchObject([{ lat: montreal[4].lat }])
      })
      it('gives its other parts their own name, where the map writes it', () => {
        expect(named('Verdun')).toMatchObject([{ price: 150, lowest: montreal[0], lat: verdun.lat, lon: verdun.lon }])
        expect(named('Rosemont')).toMatchObject([{ lat: rosemont.lat }])
      })
      it('writes each name once: the cheapest stations around it name it, and the bubble speaks for the others too', () => {
        // up close the street breaks into more groups than there are names
        const close = townPrices(montreal, 'R', 1.5, [rosemont, verdun])
        const all = (name: string) => close.filter((p) => p.name === name)
        expect(all('Verdun')).toHaveLength(1)
        expect(all('Rosemont')).toHaveLength(1)
        expect(all('Verdun')[0]).toMatchObject({ price: 150, lowest: montreal[0] })
        expect(all('Verdun')[0].stations).toBeGreaterThan(1)
        // what it frames when tapped holds all of them
        expect(all('Verdun')[0].bounds[3]).toBeGreaterThan(montreal[1].lat)
      })
      it('weighs the town by all its stations, whatever their fuel, and a part by those nearest to its name', () => {
        const diesel = { ...at('d', montreal[4].lat, -73.5, 0, 'Montréal'), prices: { D: 150 } }
        for (const reach of [1.5, 3]) {
          const weighed = townPrices([...montreal, diesel], 'R', reach, [rosemont, verdun])
          // the heart of the town and its far ends alike
          expect(weighed.filter((p) => p.name === 'Montréal').every((p) => p.weight === 10)).toBe(true)
          // Verdun's name is nearest to the three southmost stations, Rosemont's to the three northmost
          expect(weighed.find((p) => p.name === 'Verdun')).toMatchObject({ weight: 3 })
          expect(weighed.find((p) => p.name === 'Rosemont')).toMatchObject({ weight: 3 })
        }
      })
      it('leaves a part too far away out of it', () => {
        const far: PlaceLabel = { ...rosemont, lat: montreal[8].lat + 0.08 }
        const names = townPrices(montreal, 'R', 3, [far]).map((p) => p.name)
        expect(names).not.toContain('Rosemont')
        expect(names).toContain('Montréal')
      })
      it('does not take the name of a part of the town next door', () => {
        // Laval is across the river: its stations are nearest to the name, so the name is Laval's
        const laval = [
          at('l1', rosemont.lat, -73.498, 170, 'Laval'),
          at('l2', rosemont.lat + 0.001, -73.497, 171, 'Laval'),
        ]
        const withLaval = townPrices([...montreal.slice(0, 6), ...laval], 'R', 3, [rosemont])
        expect(withLaval.some((p) => p.name === 'Rosemont')).toBe(false)
      })
      it('names a group after a part only when most of the group is in that town', () => {
        // two stations of Montréal among five of Mont-Royal, whose middle is there: the bubble is Mont-Royal's
        const montRoyal = [0, 1, 2, 3, 4].map((i) =>
          at(`r${i}`, montreal[8].lat + i * 0.001, -73.49, 160, 'Mont-Royal'),
        )
        const mixed = townPrices([...montreal, ...montRoyal], 'R', 3, [rosemont, verdun])
        expect(
          mixed.find((p) => p.lowest === montreal[7] || p.lowest === montreal[8] || p.lowest === montRoyal[0]),
        ).toMatchObject({
          name: 'Mont-Royal',
        })
      })
    })
  })

  it('a town that fits in one bubble keeps its own name, whatever the map writes around it', () => {
    const label: PlaceLabel = { key: 'v', name: 'Vieux-Chambly', lat: 45.451, lon: -73.289 }
    expect(townPrices(chambly, 'R', 5, [label])).toMatchObject([{ name: 'Chambly' }])
  })

  it('keeps the same key for as long as a bubble sits at the same place under the same name', () => {
    const before = townPrices(stations, 'R', 5)
    const cheaper = stations.map((s) => (s.id === 'm1' ? { ...s, prices: { R: 120 } } : s))
    const after = townPrices(cheaper, 'R', 5)
    const marievilleKey = (prices: typeof before) => prices.find((p) => p.name === 'Marieville')!.key
    expect(marievilleKey(after)).toBe(marievilleKey(before))
  })
})

describe('which bubbles are shown', () => {
  /** A bubble, for a place of `weight` stations. */
  const bubble = (name: string, price: number, weight: number, lat = 45): AreaPrice => {
    const lowest = at(name + price, lat, -73, price, name)
    const bounds: AreaPrice['bounds'] = [-73, lat, -73, lat]
    return { key: `${name}@${lat}`, name, lat, lon: -73, lowest, price, stations: weight, weight, bounds }
  }

  it('one name at a time: the cheapest of those that share it', () => {
    const [middle, farEnd, other] = [
      bubble('Terrebonne', 147, 12),
      bubble('Terrebonne', 145, 3, 45.1),
      bubble('Mascouche', 150, 8),
    ]
    expect(oneOfEachName([middle, farEnd, other])).toMatchObject([{ key: farEnd.key }, { key: other.key }])
  })

  it('in the usual order the busiest place comes first: a town before a village', () => {
    const [village, town, bigTown] = [
      bubble('Lacolle', 134, 2),
      bubble('Napierville', 150, 6),
      bubble('Chambly', 160, 29),
    ]
    const sorted = [village, town, bigTown].sort(weightiestFirst)
    expect(sorted.map((b) => b.name)).toEqual(['Chambly', 'Napierville', 'Lacolle'])
  })

  it('a place with three times the stations (and 2 more) outranks the other: Terrebonne before Saint-Roch', () => {
    const terrebonne = bubble('Terrebonne', 142.9, 31)
    const saintRoch = bubble("Saint-Roch-de-l'Achigan", 131.5, 3)
    expect(outranks(terrebonne, saintRoch)).toBe(true)
    expect(outranks(saintRoch, terrebonne)).toBe(false)
    // 11,4 ¢ cheaper, and Terrebonne still keeps the space
    expect(winsOver(terrebonne, saintRoch)).toBe(true)
    expect(winsOver(saintRoch, terrebonne)).toBe(false)
  })

  it('Laval, with 71 stations, outranks Saint-Eustache with 18, whatever the prices', () => {
    const laval = bubble('Laval', 149.9, 71)
    const saintEustache = bubble('Saint-Eustache', 138.5, 18)
    expect(outranks(laval, saintEustache)).toBe(true)
    expect(winsOver(laval, saintEustache)).toBe(true)
    expect(winsOver(saintEustache, laval)).toBe(false)
  })

  it('counts exactly: 3 × (w + 2), so 3 stations against 1 is not clearly bigger, 7 against 1 is', () => {
    expect(outranks(bubble('A', 150, 3), bubble('B', 150, 1))).toBe(false)
    expect(outranks(bubble('A', 150, 6), bubble('B', 150, 1))).toBe(false)
    expect(outranks(bubble('A', 150, 7), bubble('B', 150, 1))).toBe(true)
    expect(outranks(bubble('A', 150, 52), bubble('B', 150, 16))).toBe(true)
  })

  it('so does one with twice the stations and 20 more: Montréal before Laval, but not 16 against 6', () => {
    const montreal = bubble('Montréal', 159.4, 187)
    const laval = bubble('Laval', 142.9, 71)
    expect(outranks(montreal, laval)).toBe(true)
    // 16,5 ¢ cheaper, and Montréal still keeps the space
    expect(winsOver(laval, montreal)).toBe(false)
    expect(outranks(bubble('A', 150, 40), bubble('B', 150, 20))).toBe(true)
    expect(outranks(bubble('A', 150, 39), bubble('B', 150, 20))).toBe(false)
    expect(outranks(bubble('A', 150, 16), bubble('B', 150, 6))).toBe(false)
  })

  it('of two places neither outranks, one at least 5 ¢ cheaper keeps the space: Saint-Roch before Saint-Lin', () => {
    const saintRoch = bubble("Saint-Roch-de-l'Achigan", 131.5, 3)
    const saintLin = bubble('Saint-Lin–Laurentides', 155.9, 7)
    expect(outranks(saintLin, saintRoch)).toBe(false)
    expect(winsOver(saintRoch, saintLin)).toBe(true)
    expect(winsOver(saintLin, saintRoch)).toBe(false)
  })

  it('counts the 5 ¢ in tenths of a cent, as prices are shown: 4,9 ¢ is not enough, 5,0 ¢ is', () => {
    const town = bubble('Saint-Lin–Laurentides', 155.9, 12)
    expect(winsOver(bubble("Saint-Roch-de-l'Achigan", 150.9, 3), town)).toBe(true)
    expect(winsOver(bubble("Saint-Roch-de-l'Achigan", 151, 3), town)).toBe(false)
    expect(winsOver(town, bubble("Saint-Roch-de-l'Achigan", 150.9, 3))).toBe(false)
    expect(winsOver(town, bubble("Saint-Roch-de-l'Achigan", 151, 3))).toBe(true)
  })

  it('a price worked out with a little floating-point error still counts as the price shown', () => {
    // 1302 × 0.1 is 130.20000000000002, and 135.2 minus that is 4.99999…
    expect(winsOver(bubble('Lacolle', 1302 * 0.1, 3), bubble('Chambly', 135.2, 12))).toBe(true)
  })

  it('less than 5 ¢ apart, the bigger keeps it, and of two about as big, the cheaper', () => {
    // 12 stations against 3: not three times as many and 2 more, but clearly more
    const bigTown = bubble('Chambly', 160, 12)
    expect(outranks(bigTown, bubble('Lacolle', 155.1, 3))).toBe(false)
    expect(winsOver(bubble('Lacolle', 155.1, 3), bigTown)).toBe(false)
    expect(winsOver(bigTown, bubble('Lacolle', 155.1, 3))).toBe(true)
    // 9 and 14 stations are about as many: the cheaper by any amount
    expect(winsOver(bubble('Anjou', 151.9, 9), bubble('Rosemont', 152, 14))).toBe(true)
    expect(winsOver(bubble('Rosemont', 152, 14), bubble('Anjou', 151.9, 9))).toBe(false)
  })

  it('a place that outranks another also comes first in the usual order', () => {
    const sorted = [
      bubble('Kirkland', 140, 6),
      bubble('Dollard-des-Ormeaux', 152, 9),
      bubble('Anjou', 139, 15),
      bubble('Montréal', 151, 187),
    ].sort(weightiestFirst)
    expect(sorted.map((b) => b.name)).toEqual(['Montréal', 'Anjou', 'Dollard-des-Ormeaux', 'Kirkland'])
    for (let i = 0; i < sorted.length; i++) {
      for (let j = 0; j < i; j++) expect(outranks(sorted[i], sorted[j])).toBe(false)
    }
  })
})

describe('the fewest stations a place needs for its bubble', () => {
  it('rises as the map zooms out: from far out, only busier places', () => {
    expect([12, 10, 9.5, 9, 8.5, 8, 7.5, 7, 6].map(minWeightAt)).toEqual([1, 1, 2, 3, 4, 4, 5, 5, 5])
  })
  it('changes only on whole half zoom levels, where the bubbles are grouped again', () => {
    expect(minWeightAt(9.99)).toBe(2)
    expect(minWeightAt(9.49)).toBe(3)
    expect(minWeightAt(8.99)).toBe(4)
    expect(minWeightAt(7.99)).toBe(5)
  })
})

describe('a town bubble only advertises a price found around it', () => {
  // a made-up province: 600 stations in 60 towns of every size, on a 300 km by 200 km piece of land
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const stations: Station[] = []
  for (let town = 0; town < 60; town++) {
    const lat = 45 + random() * 1.8
    const lon = -74.5 + random() * 3.8
    const size = town < 3 ? 80 : 1 + Math.floor(random() * 12)
    const spread = town < 3 ? 0.12 : 0.02
    for (let i = 0; i < size; i++) {
      const price = 140 + Math.floor(random() * 200) / 10
      stations.push(
        at(
          `t${town}-${i}`,
          lat + (random() - 0.5) * spread,
          lon + (random() - 0.5) * spread * 1.4,
          price,
          `Ville ${town}`,
        ),
      )
    }
  }
  const byId = new Map(stations.map((s) => [s.id, s]))

  for (const zoom of [7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12]) {
    it(`at zoom ${zoom}, its cheapest station is within ${reachKmAt(zoom, 46).toFixed(1)} km of the bubble`, () => {
      const reach = reachKmAt(zoom, 46)
      const prices = townPrices(stations, 'R', reach)
      for (const area of prices) {
        expect(straightKm(area, area.lowest)).toBeLessThanOrEqual(reach)
        // and it is named after a town that has stations there
        const [west, south, east, north] = area.bounds
        const inside = stations.filter((s) => s.lon >= west && s.lon <= east && s.lat >= south && s.lat <= north)
        expect(inside.map(townOf)).toContain(area.name)
      }
      // a town's name is written again close by only for a cheaper end of it: of the bubbles of one town, only
      // the one in its middle can have a cheaper one beside it
      const withCheaperBeside = prices.filter((area) =>
        prices.some(
          (p) => p !== area && p.name === area.name && p.price <= area.price && straightKm(p, area) <= 6 * reach,
        ),
      )
      expect(new Set(withCheaperBeside.map((area) => area.name)).size).toBe(withCheaperBeside.length)
      // no station counts for two bubbles, and what a bubble frames when tapped holds its cheapest station
      expect(prices.reduce((sum, p) => sum + p.stations, 0)).toBeLessThanOrEqual(stations.length)
      for (const { bounds, lowest } of prices) {
        const [west, south, east, north] = bounds
        expect(lowest.lon >= west && lowest.lon <= east && lowest.lat >= south && lowest.lat <= north).toBe(true)
      }
      const lowestEverywhere = Math.min(...stations.map((s) => s.prices.R!))
      expect(Math.min(...prices.map((p) => p.price))).toBe(lowestEverywhere)
      expect(prices.every((p) => byId.get(p.lowest.id) === p.lowest)).toBe(true)
    })
  }

  it('reaches about as far as a bubble is wide on screen: 20 km at zoom 7, half as far one zoom level closer', () => {
    expect(reachKmAt(7, 46)).toBeGreaterThan(19)
    expect(reachKmAt(7, 46)).toBeLessThan(21)
    expect(reachKmAt(8, 46)).toBeCloseTo(reachKmAt(7, 46) / 2, 5)
  })

  it('reaches a little less far where the stations are further north: a screen px covers less ground there', () => {
    expect(reachKmAt(7, 48)).toBeLessThan(reachKmAt(7, 46))
    expect(reachKmAt(7, 0)).toBeGreaterThan(reachKmAt(7, 46))
  })
})

describe('over a big city: Montréal and around, as the Régie lists it', () => {
  const stations = fixture.stations.map((s): Station => ({
    id: s.id,
    name: s.n,
    brand: s.b,
    address: s.a,
    region: s.r,
    lat: s.lat,
    lon: s.lon,
    prices: s.p,
    changedAt: {},
  }))
  const parts = new Set(TOWN_PARTS.map((part) => part.name))
  /** the middle of the island, between the mountain and the Métropolitaine */
  const midIsland = (p: { lat: number; lon: number }) =>
    p.lat > 45.48 && p.lat < 45.58 && p.lon > -73.7 && p.lon < -73.55
  const onTheIsland = stations.filter((s) => townOf(s) === 'Montréal')
  const LATITUDE = 45.5

  it('has stations to speak of', () => {
    expect(onTheIsland.length).toBeGreaterThan(100)
  })

  for (const zoom of [7.5, 8, 8.5, 9]) {
    it(`at zoom ${zoom}, a bubble named Montréal sits in the middle of the island`, () => {
      const montreal = townPrices(stations, 'R', reachKmAt(zoom, LATITUDE), TOWN_PARTS).filter(
        (p) => p.name === 'Montréal',
      )
      expect(montreal).toHaveLength(1)
      expect(midIsland(montreal[0])).toBe(true)
    })
  }

  for (const [zoom, atLeast] of [
    [8.5, 3],
    [9.5, 8],
    [10, 10],
    [11, 10],
  ]) {
    it(`at zoom ${zoom}, at least ${atLeast} other parts of the city have a bubble of their own, each under its own name`, () => {
      const prices = townPrices(stations, 'R', reachKmAt(zoom, LATITUDE), TOWN_PARTS)
      const ofTheCity = prices.filter((p) => parts.has(p.name) && townOf(p.lowest) === 'Montréal')
      expect(ofTheCity.length).toBeGreaterThanOrEqual(atLeast)
      expect(new Set(ofTheCity.map((p) => p.name)).size).toBe(ofTheCity.length)
      // and most of the city's stations are spoken for by a bubble
      const spokenFor = prices.filter((p) => townOf(p.lowest) === 'Montréal').reduce((sum, p) => sum + p.stations, 0)
      expect(spokenFor).toBeGreaterThan(0.8 * onTheIsland.length)
    })
  }

  for (const zoom of [8, 8.5, 9, 9.5, 10]) {
    it(`at zoom ${zoom}, Montréal outranks every part of it and every town around: none of them hides it`, () => {
      const prices = townPrices(stations, 'R', reachKmAt(zoom, LATITUDE), TOWN_PARTS)
      const montreal = prices.filter((p) => p.name === 'Montréal')
      expect(montreal.length).toBeGreaterThan(0)
      expect(montreal.every((p) => p.weight === onTheIsland.length)).toBe(true)
      const others = prices.filter((p) => p.name !== 'Montréal')
      expect(others.filter((p) => parts.has(p.name)).length).toBeGreaterThan(0)
      for (const other of others) expect(outranks(montreal[0], other), other.name).toBe(true)
    })
  }

  it('weighs each part of the city the same at every zoom, and all of them together as the city', () => {
    const weights = new Map<string, number>()
    for (const zoom of [8.5, 9, 9.5, 10, 11]) {
      for (const p of townPrices(stations, 'R', reachKmAt(zoom, LATITUDE), TOWN_PARTS)) {
        if (!parts.has(p.name)) continue
        expect(weights.get(p.name) ?? p.weight, p.name).toBe(p.weight)
        weights.set(p.name, p.weight)
      }
    }
    expect(weights.size).toBeGreaterThan(5)
    expect([...weights.values()].every((weight) => weight >= 1 && weight < onTheIsland.length)).toBe(true)
  })

  it('never writes a name twice on one screen', () => {
    for (const zoom of [7, 8, 9, 10, 11, 12]) {
      const shown = oneOfEachName(townPrices(stations, 'R', reachKmAt(zoom, LATITUDE), TOWN_PARTS))
      expect(new Set(shown.map((p) => p.name)).size).toBe(shown.length)
    }
  })
})
