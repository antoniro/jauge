import { describe, expect, it } from 'vitest'
import { station } from '../testing/stations'
import { stationName, stationWhere, townOf } from './station'

describe("a station's town", () => {
  it('is what its address ends with', () => {
    expect(townOf(station('a', 0, 150, { address: '230 av. Murdoch, Rouyn-Noranda' }))).toBe('Rouyn-Noranda')
    expect(townOf(station('a', 0, 150, { address: '37 rue Ontario, CP 69, Notre-Dame-du-Nord' }))).toBe(
      'Notre-Dame-du-Nord',
    )
  })
  it('is written normally when the Régie has it in capitals', () => {
    expect(townOf(station('a', 0, 150, { address: '1 rue A, SAINT-JEAN-SUR-RICHELIEU' }))).toBe(
      'Saint-Jean-Sur-Richelieu',
    )
  })
  it('is unknown when the address has no comma', () => {
    expect(townOf(station('a', 0, 150, { address: 'sans ville' }))).toBe('')
  })
})

describe('what a station shows of itself', () => {
  it('is its banner, or its own name when it has none', () => {
    expect(stationName(station('a', 0, 150, { name: 'DÉPANNEUR X', brand: 'Esso' }))).toBe('Esso')
    expect(stationName(station('a', 0, 150, { name: 'Dépanneur X' }))).toBe('Dépanneur X')
  })
  it('is its street and its town', () => {
    expect(stationWhere(station('a', 0, 150, { address: '37 rue Ontario, CP 69, Notre-Dame-du-Nord' }))).toBe(
      '37 rue Ontario, Notre-Dame-du-Nord',
    )
    expect(stationWhere(station('a', 0, 150, { address: 'sans ville' }))).toBe('sans ville')
  })
})
