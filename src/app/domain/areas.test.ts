import { describe, expect, it } from 'vitest'
import { station } from '../testing/stations'
import type { PlaceLabel } from './areas'
import { reachKmAt, regionPrices, townPrices } from './areas'
import { straightKm } from './ranking'
import type { Station } from './station'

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

  it('from further out, towns close together share a bubble, named after the town of the cheapest station', () => {
    const [together, alone] = townPrices(stations, 'R', 5).sort((a, b) => a.price - b.price)
    // the name, the bubble and the price are at the same place: Carignan, not the bigger town beside it
    expect(together).toMatchObject({ name: 'Carignan', price: 144, lat: carignan.lat, lon: carignan.lon })
    expect(alone).toMatchObject({ name: 'Marieville', price: 153 })
  })

  it('from even further out, a whole countryside shares one', () => {
    expect(townPrices(stations, 'R', 20)).toMatchObject([{ name: 'Carignan', price: 144 }])
  })

  it('up close, a town wider than a bubble reaches gets one for each part, but only the cheapest for a good way around', () => {
    // one long street: a station every 2 km, cheaper going north, then dearer again
    const street = Array.from({ length: 16 }, (_, i) =>
      at(`s${i}`, 45.4 + i * 0.018, -73.5, 150 + Math.abs(i - 3), 'Longueuil'),
    )
    const prices = townPrices(street, 'R', 3)
    expect(prices).toHaveLength(2)
    expect(prices[0].price).toBe(150)
    expect(prices[1].price).toBeGreaterThan(150)
    expect(prices.every((p) => p.name === 'Longueuil')).toBe(true)
    // the same name twice, but never side by side
    expect(straightKm(prices[0], prices[1])).toBeGreaterThan(4 * 3)
  })

  describe('inside a big town', () => {
    const street = Array.from({ length: 9 }, (_, i) => at(`s${i}`, 45.4 + i * 0.018, -73.5, 160 - i, 'Montréal'))
    const rosemont: PlaceLabel = { key: 'r', name: 'Rosemont', lat: street[8].lat + 0.005, lon: -73.5 }

    it('a bubble takes the name of the neighbourhood the map writes beside its cheapest station, and sits on it', () => {
      const prices = townPrices(street, 'R', 3, [rosemont])
      expect(prices.find((p) => p.lowest === street[8])).toMatchObject({ name: 'Rosemont', lat: rosemont.lat })
      // one name, one bubble: the others keep the town's
      expect(prices.filter((p) => p.name === 'Rosemont')).toHaveLength(1)
      expect(prices.some((p) => p.name === 'Montréal')).toBe(true)
    })
    it('a neighbourhood too far from the cheapest station does not name it', () => {
      const far: PlaceLabel = { ...rosemont, lat: street[8].lat + 0.05 }
      expect(townPrices(street, 'R', 3, [far]).every((p) => p.name === 'Montréal')).toBe(true)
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
    it(`at zoom ${zoom}, its cheapest station is within ${reachKmAt(zoom).toFixed(1)} km of the bubble`, () => {
      const reach = reachKmAt(zoom)
      const prices = townPrices(stations, 'R', reach)
      for (const area of prices) {
        expect(straightKm(area, area.lowest)).toBeLessThanOrEqual(reach)
        // and it is the town of that station that names it
        expect(area.name).toBe(`Ville ${area.lowest.id.slice(1).split('-')[0]}`)
      }
      // every station counts for exactly one bubble, and no bubble's stations are spread wider than twice its reach
      const [west, south, east, north] = [0, 1, 2, 3].map((i) => prices.map((p) => p.bounds[i]))
      prices.forEach((_, i) => {
        const corner = (lat: number, lon: number) => ({ lat, lon })
        expect(straightKm(corner(south[i], west[i]), corner(south[i], east[i]))).toBeLessThanOrEqual(2 * reach)
        expect(straightKm(corner(south[i], west[i]), corner(north[i], west[i]))).toBeLessThanOrEqual(2 * reach)
      })
      const lowestEverywhere = Math.min(...stations.map((s) => s.prices.R!))
      expect(Math.min(...prices.map((p) => p.price))).toBe(lowestEverywhere)
      expect(prices.every((p) => byId.get(p.lowest.id) === p.lowest)).toBe(true)
    })
  }

  it('reaches about as far as a bubble is wide on screen: 20 km at zoom 7, half as far one zoom level closer', () => {
    expect(reachKmAt(7)).toBeGreaterThan(19)
    expect(reachKmAt(7)).toBeLessThan(21)
    expect(reachKmAt(8)).toBeCloseTo(reachKmAt(7) / 2, 5)
  })
})
