// A station as the Régie lists it, and how its name and address are written. Terms: GLOSSARY.md.
export type Fuel = 'R' | 'S' | 'D'
export const FUELS: Fuel[] = ['R', 'S', 'D']

export interface Point {
  lat: number
  lon: number
}

export interface Station extends Point {
  id: string
  name: string
  /** the banner it sells under; null for an independent */
  brand: string | null
  /** "230 av. Murdoch, Rouyn-Noranda" */
  address: string
  /** its administrative region */
  region: string
  /** posted price per fuel type, in cents per litre */
  prices: Partial<Record<Fuel, number>>
  /** per fuel type, when its posted price last changed (milliseconds) */
  changedAt: Partial<Record<Fuel, number>>
}

/** What a station is called on screen: its banner, or its own name when it has none. */
export const stationName = (s: Station) => s.brand ?? s.name

/** "37 rue Ontario, CP 69, Notre-Dame-du-Nord": the street comes first and the town last, whatever is in between. */
function addressParts(address: string) {
  const parts = address.split(',').map((part) => part.trim())
  const street = parts[0]
  const town = parts.length > 1 ? parts[parts.length - 1] : ''
  // the Régie writes some towns in capitals
  const shouted = town !== '' && town === town.toUpperCase()
  return { street, town: shouted ? town.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()) : town }
}

/** The town a station's address ends with. */
export const townOf = (s: Station) => addressParts(s.address).town

/** Street and town, as shown under a station's name. */
export function stationWhere(s: Station) {
  const { street, town } = addressParts(s.address)
  return town ? `${street}, ${town}` : street
}
