import { describe, expect, it } from 'vitest'
import { station } from '../testing/stations'
import { stalePriceDays, placeName, stationName, stationWhere, townKey, townName, townOf } from './station'

describe("a station's town", () => {
  it('is what its address ends with', () => {
    expect(townOf(station('a', 0, 150, { address: '230 av. Murdoch, Rouyn-Noranda' }))).toBe('Rouyn-Noranda')
    expect(townOf(station('a', 0, 150, { address: '37 rue Ontario, CP 69, Notre-Dame-du-Nord' }))).toBe(
      'Notre-Dame-du-Nord',
    )
  })
  it('is written normally when the Régie has it in capitals', () => {
    expect(townOf(station('a', 0, 150, { address: '1 rue A, SAINT-JEAN-SUR-RICHELIEU' }))).toBe(
      'Saint-Jean-sur-Richelieu',
    )
  })
  it('is unknown when the address has no comma', () => {
    expect(townOf(station('a', 0, 150, { address: 'sans ville' }))).toBe('')
  })
})

describe('a place name', () => {
  it('keeps its small words in lower case, wherever the capitals were', () => {
    for (const [written, name] of [
      ["SAINT-ROCH-DE-L'ACHIGAN", "Saint-Roch-de-l'Achigan"],
      ["Saint-Roch-De-L'achigan", "Saint-Roch-de-l'Achigan"],
      ['SAINTE-CATHERINE-DE-LA-JACQUES-CARTIER', 'Sainte-Catherine-de-la-Jacques-Cartier'],
      ['Témiscouata-Sur-Le-Lac', 'Témiscouata-sur-le-Lac'],
      ['SAINT-LÉON-LE-GRAND', 'Saint-Léon-le-Grand'],
      ['POINTE-À-LA-CROIX', 'Pointe-à-la-Croix'],
      ['LAC-AUX-SABLES', 'Lac-aux-Sables'],
      ['Venise-En-Québec', 'Venise-en-Québec'],
      ['SainT-LOUIS-DE-BLANDFORD', 'Saint-Louis-de-Blandford'],
      ['Notre-dame-de-Pontmain', 'Notre-Dame-de-Pontmain'],
      ['Sainte-Anne de Sabrevois', 'Sainte-Anne de Sabrevois'],
    ]) {
      expect(placeName(written)).toBe(name)
    }
  })
  it('starts with a capital, even on a small word, and after a dash that starts another name', () => {
    expect(placeName('LA PRAIRIE')).toBe('La Prairie')
    expect(placeName('les cèdres')).toBe('Les Cèdres')
    expect(placeName("L'ÎLE-PERROT")).toBe("L'Île-Perrot")
    expect(placeName('ROSEMONT–LA PETITE-PATRIE')).toBe('Rosemont–La Petite-Patrie')
    expect(placeName('Saint-Lin–Laurentides')).toBe('Saint-Lin–Laurentides')
  })
  it('keeps the capital after a dropped vowel, and only there', () => {
    expect(placeName("VAL-D'OR")).toBe("Val-d'Or")
    expect(placeName("NOTRE-DAME-DE-L'ÎLE-PERROT")).toBe("Notre-Dame-de-l'Île-Perrot")
    expect(placeName("AYER'S CLIFF")).toBe("Ayer's Cliff")
  })
  it('leaves a name that is already right as it is', () => {
    const right = [
      'Rouyn-Noranda',
      'McMasterville',
      'Trois-Rivières',
      'Otterburn Park',
      'Gouvernement régional d’Eeyou Istchee',
    ]
    for (const name of right) {
      expect(placeName(name)).toBe(name)
    }
    expect(placeName('MCMASTERVILLE')).toBe('McMasterville')
  })
  it('spells "Saint" out, and leaves out what a merged town is made of', () => {
    expect(placeName('St-Jean-sur-Richelieu')).toBe('Saint-Jean-sur-Richelieu')
    expect(placeName('STE-JULIE')).toBe('Sainte-Julie')
    expect(placeName('Hemmingford (village & canton)')).toBe('Hemmingford')
    expect(placeName('Mont- Blanc')).toBe('Mont-Blanc')
  })
})

describe('one town, however its stations spell it', () => {
  const inTown = (id: string, town: string, region = 'Bas-Saint-Laurent') =>
    station(id, 0, 150, { address: `1 rue A, ${town}`, region })
  const spelled = [inTown('a', 'RIVIERE-DU-LOUP'), inTown('b', 'Rivière-du-Loup'), inTown('c', 'RIVIÈRE-DU-LOUP')]

  it('is the same town without its accents, in capitals, or with a space for a hyphen', () => {
    expect(new Set(spelled.map(townKey)).size).toBe(1)
    expect(townKey(inTown('d', 'Thetford Mines'))).toBe(townKey(inTown('e', 'THETFORD-MINES')))
    expect(townKey(inTown('f', 'Beloeil'))).toBe(townKey(inTown('g', 'Belœil')))
  })
  it('is another town in another region', () => {
    expect(townKey(inTown('h', 'Saint-Isidore', 'Montérégie'))).not.toBe(townKey(inTown('i', 'Saint-Isidore')))
  })
  it('is named the way most of its stations write it, with its accents', () => {
    expect(townName(spelled)).toBe('Rivière-du-Loup')
    expect(townName([inTown('j', 'Riviere-du-Loup'), inTown('k', 'Rivière-du-Loup')])).toBe('Rivière-du-Loup')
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

describe('a stale price', () => {
  const DAY = 24 * 60 * 60 * 1000
  const now = Date.UTC(2026, 11, 5, 12)
  const changed = (daysAgo: number) => station('a', 0, 150, { changedAt: { R: now - daysAgo * DAY } })
  it('is one that has not changed for 3 whole days or more', () => {
    expect(stalePriceDays(changed(2.9), 'R', now)).toBeNull()
    expect(stalePriceDays(changed(3), 'R', now)).toBe(3)
    expect(stalePriceDays(changed(9.5), 'R', now)).toBe(9)
  })
  it('is not said of a fuel without a price, or a price nobody knows the age of', () => {
    expect(stalePriceDays(changed(10), 'D', now)).toBeNull()
    expect(stalePriceDays(station('a', 0, 150), 'R', now)).toBeNull()
  })
})
