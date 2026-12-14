import { expect, it } from 'vitest'
import { icherchePlaces, photonPlaces, postalArea, postalCode } from './tripPlaces'

it('distinguishes full 6-character postal codes from 3-character postal areas', () => {
  expect(postalCode('J3Y 2P9')).toBe('J3Y2P9')
  expect(postalCode('h2y1c6')).toBe('H2Y1C6')
  expect(postalCode('H2Y')).toBeUndefined()
  expect(postalArea('h2y')).toBe('H2Y')
  expect(postalArea('H2Y 1C6')).toBeUndefined()
  expect(postalArea('5460 rue Bégin')).toBeUndefined()
})

it('combines former borough names with merged cities and deduplicates identical addresses', () => {
  const results = icherchePlaces([
    {
      index: 'adresses',
      properties: { nom: '5460 rue Bégin, Longueuil J3Y2P9' },
      bbox: [-73.439, 45.4733, -73.439, 45.4733],
    },
    {
      index: 'anciennes-adresses',
      properties: {
        nom: '5460 rue Bégin, Saint-Hubert J3Y2P9',
        renvoiNom: '5460 rue Bégin, Longueuil J3Y2P9',
      },
      bbox: [-73.439, 45.4733, -73.439, 45.4733],
    },
    {
      index: 'anciennes-municipalites',
      properties: { nom: 'Saint-Hubert', renvoiNom: 'Longueuil', regAdmin: 'Montérégie' },
      bbox: [-73.4896, 45.4328, -73.3385, 45.5531],
    },
    {
      index: 'codes-postaux',
      properties: { nom: 'J3Y2P9' },
      bbox: [-73.439, 45.473, -73.438, 45.474],
    },
    {
      index: 'zones-postales',
      properties: { nom: 'H2Y' },
      bbox: [-73.56, 45.5, -73.54, 45.51],
    },
  ])
  expect(results.map((r) => r.name)).toEqual([
    '5460 rue Bégin, Saint-Hubert (Longueuil)',
    'Saint-Hubert, Longueuil',
    'Code postal J3Y 2P9',
    'Secteur postal H2Y',
  ])
})

it('filters Photon fallback results to Quebec and skips random houses for neighbourhood queries', () => {
  const results = photonPlaces(
    [
      {
        geometry: { coordinates: [-73.56, 45.49] },
        properties: { name: 'Griffintown', district: 'Le Sud-Ouest', city: 'Montréal', state: 'Québec', type: 'other' },
      },
      {
        geometry: { coordinates: [-73.56, 45.49] },
        properties: { name: 'Dentiste Griffintown', city: 'Montréal', state: 'Québec', type: 'house' },
      },
      {
        geometry: { coordinates: [-75.7, 45.4] },
        properties: { name: 'Griffintown', city: 'Ottawa', state: 'Ontario', type: 'other' },
      },
    ],
    'griffintown',
  )
  expect(results).toEqual([{ name: 'Griffintown, Le Sud-Ouest, Montréal', lat: 45.49, lon: -73.56 }])
})
