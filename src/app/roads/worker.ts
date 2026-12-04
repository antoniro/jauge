// The road distance worker: downloads the road tiles around the starting point, keeps them (in memory, and in the
// browser's cache for the next visit), and measures the fastest route to every station asked for, away from the
// screen's thread so nothing waits for it. Why and how: docs/adr/0008, docs/roads.md. Asked by useRoadDistances.ts.
import type { Network, Snap } from './network.ts'
import { assemble, measure, snap } from './network.ts'
import type { RawTile } from './tile.ts'
import { TILE_DEG, decodeTile, tileKey, tileOf } from './tile.ts'
import type { MeasureAnswer, MeasureAsk } from './messages.ts'

/** The tiles reach this much past the search radius: a route may leave the circle to come back in. */
const MARGIN_KM = 5
/** After the tiles could not be found, they are not asked for again before this, in ms. */
const RETRY_MS = 60_000
/** A station farther than this from any road is not on the network: its distance stays estimated. */
const OFF_ROAD_M = 2000
/** Tiles downloaded at once. */
const PARALLEL = 6
const CACHE_PREFIX = 'jauge-roads-'

interface Index {
  format: number
  version: string
  tileDeg: number
  tiles: Record<string, number>
}
/** Where each station meets its road, worked out when the tiles were built: [tile, edge, along, lat, lon]. */
type Matches = Record<string, [string, number, number, number, number]>

let index: Index | null = null
let indexFailedAt = -Infinity
let matches: Matches | null = null
const tiles = new Map<string, RawTile>()
/** tiles that could not be loaded for this version: asked again only after RETRY_MS */
const failed = new Map<string, number>()
let assembled: { keys: string; net: Network } | null = null

async function cached(url: string): Promise<Response> {
  const cache = 'caches' in self && index ? await caches.open(CACHE_PREFIX + index.version) : null
  const hit = await cache?.match(url)
  if (hit) return hit
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  await cache?.put(url, response.clone())
  return response
}

async function bytesOf(response: Response) {
  const raw = new Uint8Array(await response.arrayBuffer())
  // gzipped, unless the server already unzipped it on the way
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  const unzipped = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(unzipped).arrayBuffer())
}

async function loadIndex(base: string) {
  if (index || performance.now() - indexFailedAt < RETRY_MS) return index
  try {
    const response = await fetch(new URL(`${base}roads/latest.json`, location.origin))
    if (!response.ok) throw new Error(String(response.status))
    const read = (await response.json()) as Index
    if (read.format !== 1 || read.tileDeg !== TILE_DEG) throw new Error(`format ${read.format}`)
    index = read
    // tiles of an older version are of no use any more
    if ('caches' in self)
      for (const name of await caches.keys())
        if (name.startsWith(CACHE_PREFIX) && name !== CACHE_PREFIX + read.version) await caches.delete(name)
  } catch {
    indexFailedAt = performance.now()
  }
  return index
}

const folder = (base: string) => new URL(`${base}roads/${index!.version}/`, location.origin)

async function loadMatches(base: string) {
  if (matches) return matches
  try {
    matches = ((await (await cached(new URL('stations.json', folder(base)).href)).json()) as { stations: Matches })
      .stations
  } catch {
    // without them every station is put on its road here, which takes a little longer
    return null
  }
  return matches
}

async function loadTiles(base: string, keys: string[]) {
  const missing = keys.filter(
    (key) => !tiles.has(key) && !(performance.now() - (failed.get(key) ?? -Infinity) < RETRY_MS),
  )
  for (let i = 0; i < missing.length; i += PARALLEL)
    await Promise.all(
      missing.slice(i, i + PARALLEL).map(async (key) => {
        try {
          const bytes = await bytesOf(await cached(new URL(`${key}.bin.gz`, folder(base)).href))
          const [x, y] = key.split('_').map(Number)
          tiles.set(key, decodeTile(bytes, x, y))
        } catch {
          failed.set(key, performance.now())
        }
      }),
    )
}

/** The tiles that cover `km` around a point, among those that exist. */
function tilesAround(from: { lat: number; lon: number }, km: number) {
  const dLat = km / 111.2
  const dLon = km / (111.2 * Math.cos((from.lat * Math.PI) / 180))
  const [x0, y0] = tileOf(from.lat - dLat, from.lon - dLon)
  const [x1, y1] = tileOf(from.lat + dLat, from.lon + dLon)
  const keys: string[] = []
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++) if (index!.tiles[tileKey(x, y)]) keys.push(tileKey(x, y))
  return keys
}

async function answer(ask: MeasureAsk): Promise<MeasureAnswer> {
  const t0 = performance.now()
  const none: MeasureAnswer = { id: ask.id, from: ask.from, radiusKm: ask.radiusKm, distances: null }
  if (!(await loadIndex(ask.base))) return none
  const keys = tilesAround(ask.from, ask.radiusKm + MARGIN_KM)
  await Promise.all([loadTiles(ask.base, keys), loadMatches(ask.base)])
  const t1 = performance.now()
  const have = keys.filter((key) => tiles.has(key))
  const joined = have.join()
  if (assembled?.keys !== joined) assembled = { keys: joined, net: assemble(have.map((key) => tiles.get(key)!)) }
  const { net } = assembled
  const t2 = performance.now()

  const start = snap(net, ask.from)
  if (!start || start.offM > OFF_ROAD_M) return { ...none, distances: [] }
  const targets = ask.stations.map(({ id, lat, lon }): Snap | null => {
    const match = matches?.[id]
    // matched when the tiles were built, if the station has not moved since
    if (match && match[3] === lat && match[4] === lon) {
      const first = net.firstEdge.get(match[0])
      if (first != null) return { e: first + match[1], t: match[2], offM: 0 }
    }
    const at = snap(net, { lat, lon })
    return at && at.offM <= OFF_ROAD_M ? at : null
  })
  const reached = measure(net, start, targets)
  const t3 = performance.now()
  const distances: [string, number, number][] = []
  reached.forEach((r, i) => {
    if (r) distances.push([ask.stations[i].id, r.km, r.highwayKm])
  })
  return {
    ...none,
    distances,
    timing: {
      loadMs: t1 - t0,
      assembleMs: t2 - t1,
      measureMs: t3 - t2,
      tiles: have.length,
      junctions: net.V,
      downloadedKb: Math.round(keys.reduce((sum, key) => sum + (index!.tiles[key] ?? 0), 0) / 1024),
    },
  }
}

// Only the latest question is answered: while the tiles load, the person may have moved on.
let waiting: MeasureAsk | null = null
let busy = false
self.onmessage = async (event: MessageEvent<MeasureAsk>) => {
  waiting = event.data
  if (busy) return
  busy = true
  while (waiting) {
    const ask = waiting
    waiting = null
    let reply: MeasureAnswer
    try {
      reply = await answer(ask)
    } catch {
      reply = { id: ask.id, from: ask.from, radiusKm: ask.radiusKm, distances: null }
    }
    self.postMessage(reply)
  }
  busy = false
}
