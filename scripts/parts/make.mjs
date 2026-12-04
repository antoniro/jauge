// Lists the named parts of the towns that are wider than a price bubble (boroughs, sectors, towns merged into a
// city), for the map's bubbles: src/app/domain/townParts.json. The names and where they are come from the base map
// itself (OpenFreeMap's tiles, made from OpenStreetMap), which only writes them from close up.
// `npm run parts` reads the stations shipped with the site; `node scripts/parts/make.mjs <stations.json>` reads
// others. GitHub runs it each month on the latest stations (.github/workflows/town-parts.yml). It needs the network.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
// both come with MapLibre, which reads the same tiles with them
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { placeName, sameName, townKey } from '../../src/app/domain/station.ts'

const STATIONS = process.argv[2] ?? new URL('../../public/data/stations.json', import.meta.url)
const OUT = new URL('../../src/app/domain/townParts.json', import.meta.url)
const TILES = 'https://tiles.openfreemap.org/planet'
/** The tiles' zoom level: the first one at which the base map names parts of towns. */
const ZOOM = 11
/** A town needs parts when it has a station this far from its middle (a bubble's reach at zoom 9.5), in km... */
const WIDE_KM = 3.6
/** ...and at least this many stations. */
const WIDE_STATIONS = 3
/** A part is kept when one of the town's stations is this close to its name, in km: across a river is another town. */
const CLOSE_KM = 1.8
/** Two names of one town closer than this, in km, are not parts people tell apart: voting districts, say. */
const APART_KM = 1
/** Named on the map, but not what anyone calls the place: skip.json, by town. */
const SKIP = JSON.parse(readFileSync(new URL('./skip.json', import.meta.url), 'utf8')).skip
const skipped = new Set(SKIP.map(({ name, town }) => `${sameName(name)}|${sameName(town)}`))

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
    const town = townKey(nearest)
    if (skipped.has(`${sameName(name)}|${town.split('|')[0]}`)) continue
    parts.set(`${name}|${town}`, { name, town, at: { lat: Number(at.lat.toFixed(4)), lon: Number(at.lon.toFixed(4)) } })
  }
}

// two names of one town written almost on the same spot: neither says which part of the town a price is in
const crowded = new Set()
for (const a of parts.values()) {
  for (const b of parts.values()) {
    if (a !== b && a.town === b.town && km(a.at, b.at) < APART_KM) crowded.add(a)
  }
}
if (crowded.size) console.log(`left out, too close to another: ${[...crowded].map(({ name }) => name).join(', ')}`)

const rows = [...parts.values()]
  .filter((part) => !crowded.has(part))
  .map(({ name, at }) => [name, at.lat, at.lon])
  .sort(([a], [b]) => a.localeCompare(b, 'fr'))
writeFileSync(
  OUT,
  JSON.stringify({
    about:
      'The named parts of the towns wider than a price bubble, by name, latitude and longitude. Written by scripts/parts/make.mjs from the base map, © OpenStreetMap contributors (ODbL): do not edit by hand.',
    parts: rows,
  }),
)
console.log(`${rows.length} parts written`)
