// Writes the small road tiles the browser tests measure on (e2e/fixtures/roads/): the main roads only (secondary and
// up) around the test stations, cut from real tiles, so the tests need no network and stay small.
// Usage: node scripts/roads/fixture.mjs <real tiles folder> [out folder]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { assemble } from '../../src/app/roads/network.ts'
import { CLASS_MASK, FORMAT, HIGHWAY, ONEWAY, TILE_DEG, decodeTile, tileKey, tileOf } from '../../src/app/roads/tile.ts'
import { cutTiles } from './tiles.mjs'

const [from, out = new URL('../../e2e/fixtures/roads/', import.meta.url).pathname] = process.argv.slice(2)
/** Road types kept: motorways to secondary roads, and their ramps. */
const LAST_CLASS = 7
const { stations } = JSON.parse(readFileSync(new URL('../../e2e/fixtures/stations.json', import.meta.url), 'utf8'))
const lats = stations.map((s) => s.lat)
const lons = stations.map((s) => s.lon)
const [x0, y0] = tileOf(Math.min(...lats) - 0.05, Math.min(...lons) - 0.05)
const [x1, y1] = tileOf(Math.max(...lats) + 0.05, Math.max(...lons) + 0.05)
const index = JSON.parse(readFileSync(`${from}/index.json`, 'utf8')).tiles
const tiles = []
for (let x = x0; x <= x1; x++)
  for (let y = y0; y <= y1; y++)
    if (index[tileKey(x, y)]) tiles.push(decodeTile(gunzipSync(readFileSync(`${from}/${tileKey(x, y)}.bin.gz`)), x, y))
const net = assemble(tiles)

const edges = []
for (let e = 0; e < net.E; e++) if (net.ev[e] >= 0 && (net.flags[e] & CLASS_MASK) <= LAST_CLASS) edges.push(e)
const used = new Int32Array(net.V).fill(-1)
let V = 0
for (const e of edges) for (const v of [net.eu[e], net.ev[e]]) if (used[v] < 0) used[v] = V++
const g = { V, lat: new Int32Array(V), lon: new Int32Array(V), border: new Uint8Array(V), E: edges.length }
for (let v = 0; v < net.V; v++)
  if (used[v] >= 0) {
    g.lat[used[v]] = net.lat[v]
    g.lon[used[v]] = net.lon[v]
  }
Object.assign(g, {
  eu: Int32Array.from(edges, (e) => used[net.eu[e]]),
  ev: Int32Array.from(edges, (e) => used[net.ev[e]]),
  len: Float64Array.from(edges, (e) => net.len[e]),
  cls: Uint8Array.from(edges, (e) => net.flags[e] & CLASS_MASK),
  oneway: Uint8Array.from(edges, (e) => (net.flags[e] & ONEWAY ? 1 : 0)),
  fast: Uint8Array.from(edges, (e) => (net.flags[e] & HIGHWAY ? 1 : 0)),
  rate: Float64Array.from(edges, (e) => net.rate[e]),
})

mkdirSync(out, { recursive: true })
const written = {}
for (const [key, t] of cutTiles(g).tiles) {
  const gz = gzipSync(t.bytes, { level: 9 })
  writeFileSync(`${out}/${key}.bin.gz`, gz)
  written[key] = gz.length
}
const total = Object.values(written).reduce((a, b) => a + b, 0)
writeFileSync(
  `${out}/index.json`,
  JSON.stringify({ format: FORMAT, version: 'e2e', tileDeg: TILE_DEG, tiles: written }),
)
console.log(`${Object.keys(written).length} tiles, ${g.V} junctions, ${g.E} edges, ${(total / 1024).toFixed(0)} KB`)
