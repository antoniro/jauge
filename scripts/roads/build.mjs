// Builds the road tiles the app measures road distances with, from what read_osm.py read out of an OpenStreetMap
// extract. Run by .github/workflows/roads.yml every three months; how and why: docs/roads.md, docs/adr/0008.
//
// Usage: node scripts/roads/build.mjs <read_osm.py's folder> <extract outline .poly> <stations.json> <out folder>
// Writes into <out folder>: index.json, one <x>_<y>.bin.gz per tile, stations.json (where each station meets its
// road), LICENSE.txt and README.txt (the tiles are OpenStreetMap data, under the ODbL).
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { OFF_ROAD_M, assemble, snap } from '../../src/app/roads/network.ts'
import { FORMAT, TILE_DEG, decodeTile } from '../../src/app/roads/tile.ts'
import { buildGraph, insideRings, parsePoly } from './graph.mjs'
import { cutTiles } from './tiles.mjs'

const [rawDir, polyPath, stationsPath, outDir] = process.argv.slice(2)
if (!outDir) {
  console.error('usage: node scripts/roads/build.mjs <raw folder> <outline.poly> <stations.json> <out folder>')
  process.exit(2)
}
const t0 = performance.now()
const seconds = () => ((performance.now() - t0) / 1000).toFixed(0) + ' s'

const meta = JSON.parse(readFileSync(`${rawDir}/meta.json`, 'utf8'))
const lines = (path) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
const ways = lines(`${rawDir}/ways.jsonl`)
const ids = new BigInt64Array(readFileSync(`${rawDir}/way_nodes.bin`).buffer.slice(0))
const coords = new Int32Array(readFileSync(`${rawDir}/way_coords.bin`).buffer.slice(0))
const nodeIds = Float64Array.from(ids, Number)
const lat = new Int32Array(nodeIds.length)
const lon = new Int32Array(nodeIds.length)
for (let i = 0; i < nodeIds.length; i++) {
  lat[i] = coords[2 * i]
  lon[i] = coords[2 * i + 1]
}
const nodes = new Map(lines(`${rawDir}/nodes.jsonl`).map(([id, tags]) => [id, tags]))
console.log(`read ${ways.length} roads, ${nodeIds.length} road nodes, ${nodes.size} barriers and lights (${seconds()})`)

const inside = insideRings(parsePoly(readFileSync(polyPath, 'utf8')))
const g = buildGraph({ ways, nodeIds, lat, lon }, nodes, { inside })
const borders = g.border.reduce((n, b) => n + b, 0)
let km = 0
for (let e = 0; e < g.E; e++) km += g.len[e] / 1000
console.log(
  `graph: ${g.V} junctions, ${g.E} edges, ${km.toFixed(0)} km of road, ${borders} roads leaving the area (${seconds()})`,
)

const { tiles } = cutTiles(g)
mkdirSync(outDir, { recursive: true })
const index = {}
let total = 0
const decoded = []
const hash = createHash('sha256')
for (const [key, t] of tiles) {
  hash.update(key).update(t.bytes)
  const gz = gzipSync(t.bytes, { level: 9 })
  writeFileSync(`${outDir}/${key}.bin.gz`, gz)
  index[key] = gz.length
  total += gz.length
  decoded.push(decodeTile(t.bytes, t.x, t.y))
}
console.log(`${tiles.size} tiles, ${(total / 1048576).toFixed(2)} MB compressed (${seconds()})`)

// Every station is put on its road now, once, on the whole network: the app only has to look it up. A station
// added since, or moved, is put on its road by the app itself; one too far from any road is left to the app too,
// which keeps its estimate.
const net = assemble(decoded)
const firsts = [...net.firstEdge].sort((a, b) => a[1] - b[1])
const tileOfEdge = (e) => {
  let lo = 0
  let hi = firsts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (firsts[mid][1] <= e) lo = mid
    else hi = mid - 1
  }
  return firsts[lo]
}
const { stations } = JSON.parse(readFileSync(stationsPath, 'utf8'))
const matched = {}
const far = []
for (const s of stations) {
  const at = snap(net, s)
  if (!at || at.offM > OFF_ROAD_M) {
    far.push(s)
    continue
  }
  const [key, first] = tileOfEdge(at.e)
  matched[s.id] = [key, at.e - first, Math.round(at.t * 1000) / 1000, s.lat, s.lon]
  if (at.offM > 500) far.push(s)
}
/**
 * The day the OpenStreetMap data dates from, and a fingerprint of what was built: the same data built again with
 * other stations or other rules is another version, in its own folder, so a phone never mixes tiles of two builds.
 */
const version = `${meta.timestamp.slice(0, 10)}-${hash.update(JSON.stringify(matched)).digest('hex').slice(0, 8)}`
writeFileSync(`${outDir}/stations.json`, JSON.stringify({ version, stations: matched }))
console.log(
  `${Object.keys(matched).length} of ${stations.length} stations put on a road; ${far.length} more than 500 m from one`,
)

writeFileSync(
  `${outDir}/index.json`,
  JSON.stringify({ format: FORMAT, version, tileDeg: TILE_DEG, osm: meta.timestamp, tiles: index }),
)
writeFileSync(
  `${outDir}/LICENSE.txt`,
  `These road tiles are made from OpenStreetMap data (${meta.timestamp}), © OpenStreetMap contributors.
They are a database made available under the Open Database License (ODbL) 1.0:
https://opendatacommons.org/licenses/odbl/1-0/ — see https://www.openstreetmap.org/copyright
Any rights in individual contents of the database are licensed under the Database Contents License:
https://opendatacommons.org/licenses/dbcl/1-0/

stations.json, which says where each fuel station meets its road, is a separate file: the stations come from the
Régie de l'énergie du Québec's public list and are not part of the OpenStreetMap database.
`,
)
writeFileSync(
  `${outDir}/README.txt`,
  `Jauge's road tiles: Quebec's drivable roads, for measuring road distances in the app (https://github.com/antoniro/jauge).
Built ${new Date().toISOString().slice(0, 10)} from an extract of Quebec (Geofabrik's or OpenStreetMap France's) dated ${meta.timestamp}, by scripts/roads/
(read_osm.py, then build.mjs). Road speeds and access rules follow OSRM's car profile (BSD 2-Clause, © Project OSRM
contributors). The format is described in docs/roads.md of the repository.
`,
)
console.log(`done in ${seconds()}; peak memory ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB`)
