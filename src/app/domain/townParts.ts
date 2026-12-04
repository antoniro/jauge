// The named parts of the towns that are wider than a price bubble: boroughs, sectors, towns merged into a city.
// Inside such a town the map's bubbles take these names (areas.ts). The list is data (townParts.json), written by
// `npm run parts` (scripts/parts/make.mjs) from the base map's own place names, © OpenStreetMap contributors, and
// made again each month by GitHub.
import type { PlaceLabel } from './areas'
import data from './townParts.json'

const PARTS = data.parts as [name: string, lat: number, lon: number][]

export const TOWN_PARTS: PlaceLabel[] = PARTS.map(([name, lat, lon]) => ({
  key: `${name}@${lat},${lon}`,
  name,
  lat,
  lon,
}))
