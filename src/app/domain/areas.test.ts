import { describe, expect, it } from 'vitest'
import { station } from '../testing/stations'
import type { PlaceLabel } from './areas'
import { placePrices, regionPrices } from './areas'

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

describe('one price per place name', () => {
  const longueuil: PlaceLabel = { key: 'l', name: 'Longueuil', lat: 45.53, lon: -73.51 }
  const brossard: PlaceLabel = { key: 'b', name: 'Brossard', lat: 45.45, lon: -73.46 }
  const stations = [station('a', 0, 150), station('b', 0, 147), station('c', 0, 155), station('nowhere', 0, 120)]
  const labelOf = { a: longueuil, b: longueuil, c: brossard, nowhere: null }
  const prices = placePrices(stations, 'R', (s) => labelOf[s.id as keyof typeof labelOf])

  it('is the lowest posted price among the stations that count for that name', () => {
    expect(prices.get('l')).toMatchObject({ name: 'Longueuil', price: 147, lowest: stations[1] })
    expect(prices.get('b')).toMatchObject({ name: 'Brossard', price: 155 })
  })
  it('sits on the name, and ignores stations that belong to no name', () => {
    expect(prices.get('l')).toMatchObject({ lat: 45.53, lon: -73.51 })
    expect(prices.size).toBe(2)
  })
})
