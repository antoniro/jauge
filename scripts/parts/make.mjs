// Lists the named parts of the towns that are wider than a price bubble (boroughs, sectors, towns merged into a
// city), for the map's bubbles: src/app/domain/townParts.ts. The names and where they are come from the base map
// itself (OpenFreeMap's tiles, made from OpenStreetMap), which only writes them from close up.
// Run it again (`npm run parts`, after `npm run snapshot`) when towns gain or lose stations; it needs the network.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
// both come with MapLibre, which reads the same tiles with them
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { placeName, sameName, townKey } from '../../src/app/domain/station.ts'

const STATIONS = new URL('../../public/data/stations.json', import.meta.url)
const OUT = new URL('../../src/app/domain/townParts.ts', import.meta.url)
const TILES = 'https://tiles.openfreemap.org/planet'
/** The tiles' zoom level: the first one at which the base map names parts of towns. */
const ZOOM = 11
/** A town needs parts when it has a station this far from its middle (a bubble's reach at zoom 9.5), in km... */
const WIDE_KM = 3.6
/** ...and at least this many stations. */
const WIDE_STATIONS = 3
/** A part is kept when one of the town's stations is this close to its name, in km: across a river is another town. */
const CLOSE_KM = 1.8
/** Named on the map, but not what anyone calls the place: voting districts, and names every town has. */
const NOT_PLACES = new Set(['Centre-Ville', 'Champlain', 'Robert-Cauchon', 'Georges-Leduc', 'Notre-Dame-du-Sourire'])

const radians = (degrees) => (degrees * Math.PI) / 180
function km(a, b) {
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lon - a.lon) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
const middle = (values) => values.toSorted((a, b) => a - b)[values.length >> 1]
/** The tile a point is in, as "x/y". */
function tileOf({ lat, lon }) {
  const across = 2 ** ZOOM
  const x = Math.floor(((lon + 180) / 360) * across)
  const y = Math.floor(((1 - Math.asinh(Math.tan(radians(lat))) / Math.PI) / 2) * across)
  return `${x}/${y}`
}

const stations = JSON.parse(readFileSync(STATIONS, 'utf8')).stations.map((s) => ({
  address: s.a,
  region: s.r,
  lat: s.lat,
  lon: s.lon,
}))
const towns = Map.groupBy(stations, townKey)
const wide = new Map(
  [...towns].filter(([, group]) => {
    const at = { lat: middle(group.map((s) => s.lat)), lon: middle(group.map((s) => s.lon)) }
    return group.length >= WIDE_STATIONS && group.some((s) => km(at, s) > WIDE_KM)
  }),
)
const townNames = new Set([...towns.keys()].map((key) => key.split('|')[0]))
const wanted = new Set([...wide.values()].flat().map(tileOf))
console.log(`${wide.size} wide towns, ${wanted.size} tiles to read`)

const { tiles } = await (await fetch(TILES)).json()
const parts = new Map()
for (const tile of wanted) {
  const [x, y] = tile.split('/').map(Number)
  const response = await fetch(tiles[0].replace('{z}', ZOOM).replace('{x}', x).replace('{y}', y))
  if (!response.ok) throw new Error(`tile ${ZOOM}/${tile}: ${response.status}`)
  let bytes = Buffer.from(await response.arrayBuffer())
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes)
  const places = new VectorTile(new PbfReader(bytes)).layers.place
  for (let i = 0; i < (places?.length ?? 0); i++) {
    const feature = places.feature(i)
    if (feature.properties.class !== 'suburb' || !feature.properties.name) continue
    const [[point]] = feature.loadGeometry()
    // a name just past the edge belongs to the tile next door
    if (point.x < 0 || point.y < 0 || point.x >= places.extent || point.y >= places.extent) continue
    const across = 2 ** ZOOM
    const at = {
      lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + point.y / places.extent)) / across))) * 180) / Math.PI,
      lon: ((x + point.x / places.extent) / across) * 360 - 180,
    }
    // the town it is a part of is the town of the station nearest its name
    const nearest = stations.reduce((a, b) => (km(at, b) < km(at, a) ? b : a))
    if (km(at, nearest) > CLOSE_KM || !wide.has(townKey(nearest))) continue
    // "Rosemont–La Petite-Patrie" is two neighbourhoods under one council: the first one names it well enough,
    // unless a town already has that name ("Mercier–Hochelaga-Maisonneuve", and Mercier on the south shore)
    const names = feature.properties.name.split('–').map(placeName)
    const name = names.find((one) => !townNames.has(sameName(one))) ?? names[0]
    if (NOT_PLACES.has(name)) continue
    parts.set(`${name}|${townKey(nearest)}`, [name, Number(at.lat.toFixed(4)), Number(at.lon.toFixed(4))])
  }
}

const rows = [...parts.values()].sort(([a], [b]) => a.localeCompare(b, 'fr'))
writeFileSync(
  OUT,
  `// The named parts of the towns that are wider than a price bubble: boroughs, sectors, towns merged into a city.
// Inside such a town the map's bubbles take these names (areas.ts). Written by \`npm run parts\`
// (scripts/parts/make.mjs) from the base map's own place names, © OpenStreetMap contributors: do not edit by hand.
import type { PlaceLabel } from './areas'

const PARTS: [name: string, lat: number, lon: number][] = [
${rows.map(([name, lat, lon]) => `  [${JSON.stringify(name).replace(/^"(.*)"$/, (_all, text) => (text.includes("'") ? `"${text}"` : `'${text}'`))}, ${lat}, ${lon}],`).join('\n')}
]

export const TOWN_PARTS: PlaceLabel[] = PARTS.map(([name, lat, lon]) => ({ key: \`\${name}@\${lat},\${lon}\`, name, lat, lon }))
`,
)
console.log(`${rows.length} parts written`)
