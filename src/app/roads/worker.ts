// The road distance worker: downloads the road tiles around the starting point, keeps them (in memory, and in the
// browser's cache for the next visit), and measures the fastest route to every station asked for, away from the
// screen's thread so nothing waits for it. Why and how: docs/adr/0008, docs/roads.md. Asked by useRoadDistances.ts.
import type { Matches, Network } from './network.ts'
import { assemble, measureFrom, routeTrip } from './network.ts'
import type { RawTile } from './tile.ts'
import { TILE_DEG, decodeTile, tileKey, tileOf } from './tile.ts'
import type { MeasureAnswer, MeasureAsk, TripAsk, TripAnswer } from './messages.ts'
import { RETRY_MS } from './messages.ts'

/** The tiles reach this much past the search radius: a route may leave the circle to come back in. */
const MARGIN_KM = 5
/** Tiles downloaded at once. */
const PARALLEL = 6
const CACHE_PREFIX = 'jauge-roads-'

interface Index {
  format: number
  version: string
  tileDeg: number
  tiles: Record<string, number>
}

let index: Index | null = null
let indexFailedAt = -Infinity
/** the last time the index was asked for, the site said it has no road tiles (or none this page can read) */
let indexAbsent = false
let matches: Matches | null = null
const tiles = new Map<string, RawTile>()
/** tiles that could not be loaded for this version: asked again only after RETRY_MS */
const failed = new Map<string, number>()
let assembled: { keys: string; net: Network } | null = null

/** A file the site no longer has: a newer build of the tiles may have replaced the one this page knew. */
let gone = false

/** The browser's cache for this version of the tiles. It can refuse, even at once (a private window): none then. */
async function openCache() {
  try {
    return 'caches' in self && index ? await caches.open(CACHE_PREFIX + index.version) : null
  } catch {
    return null
  }
}

/** From the browser's cache, else from the site. The cache can refuse (a private window, no space left): the site then. */
async function cached(url: string): Promise<Response> {
  const cache = await openCache()
  const hit = await cache?.match(url).catch(() => undefined)
  if (hit) return hit
  const response = await fetch(url)
  if (response.status === 404) gone = true
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  await cache?.put(url, response.clone()).catch(() => {})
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
  const read = await readIndex(base)
  if (!read || read === 'absent') {
    indexFailedAt = performance.now()
    indexAbsent = read === 'absent'
    return null
  }
  await takeVersion(read)
  return index
}

/**
 * The index of the newest tiles; 'absent' when the site says there is none (or none this page can read); null when
 * it could not be had for now (no network, the site failing for a while).
 */
async function readIndex(base: string): Promise<Index | 'absent' | null> {
  let response: Response
  try {
    // checked with the site each time (a short question when it has not changed): a newer build shows at once
    response = await fetch(new URL(`${base}roads/latest.json`, location.origin), { cache: 'no-cache' })
  } catch {
    return null
  }
  if (response.status === 404 || response.status === 410) return 'absent'
  if (!response.ok) return null
  try {
    const read = (await response.json()) as Index
    return read.format === 1 && read.tileDeg === TILE_DEG ? read : 'absent'
  } catch {
    // cut short on the way
    return null
  }
}

/** From now on, the tiles of this version only: two builds are never put together. */
async function takeVersion(read: Index) {
  index = read
  tiles.clear()
  failed.clear()
  matches = null
  assembled = null
  // tiles of an older version are of no use any more
  try {
    if ('caches' in self)
      for (const name of await caches.keys())
        if (name.startsWith(CACHE_PREFIX) && name !== CACHE_PREFIX + read.version) await caches.delete(name)
  } catch {
    // the browser keeps no cache here (a private window): nothing to clear
  }
}

/**
 * A tile the site no longer has: the page may have stayed open while a newer build replaced the tiles it knows (the
 * site keeps only the newest). Says whether there is one, after taking it.
 */
async function newerBuild(base: string) {
  if (!gone) return false
  gone = false
  const read = await readIndex(base)
  if (!read || read === 'absent' || read.version === index?.version) return false
  await takeVersion(read)
  return true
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
  const none: MeasureAnswer = { id: ask.id, from: ask.from, distances: null, retry: true }
  // no index for now is not the end: like a missing tile, every distance stays estimated until it can be had
  if (!(await loadIndex(ask.base))) return indexAbsent ? none : { ...none, distances: [] }
  const keys = tilesAround(ask.from, ask.radiusKm + MARGIN_KM)
  await Promise.all([loadTiles(ask.base, keys), loadMatches(ask.base)])
  // a tile missing in the middle would send routes the long way round, and look exact: until it can be had, every
  // distance stays estimated
  if (keys.some((key) => !tiles.has(key)))
    return (await newerBuild(ask.base)) ? answer(ask) : { ...none, distances: [] }
  const joined = keys.join()
  if (assembled?.keys !== joined) assembled = { keys: joined, net: assemble(keys.map((key) => tiles.get(key)!)) }
  const reached = measureFrom(assembled.net, ask.from, ask.stations, matches) ?? []
  const distances: [string, number, number][] = []
  reached.forEach((r, i) => {
    if (r) distances.push([ask.stations[i].id, r.km, r.highwayKm])
  })
  return { ...none, distances, retry: false }
}

/** Keep the tiles along the trip, allowing for roads that bend away from the straight line. Include a tile
 * whenever its centre is within half its diagonal of the corridor, so we do not miss a corner. */
function tripTiles({ from, end }: TripAsk) {
  const kx = 111.2 * Math.cos(((from.lat + end.lat) * Math.PI) / 360)
  const ky = 111.2
  const dx = (end.lon - from.lon) * kx,
    dy = (end.lat - from.lat) * ky
  const length = Math.hypot(dx, dy)
  const width = Math.min(50, 15 + length * 0.15) + (TILE_DEG * Math.hypot(kx, ky)) / 2
  return Object.keys(index!.tiles).filter((key) => {
    const [x, y] = key.split('_').map(Number)
    const east = ((x + 0.5) * TILE_DEG - from.lon) * kx
    const north = ((y + 0.5) * TILE_DEG - from.lat) * ky
    const t = length ? Math.max(0, Math.min(1, (east * dx + north * dy) / (length * length))) : 0
    return Math.hypot(east - t * dx, north - t * dy) <= width
  })
}

async function trip(ask: TripAsk): Promise<TripAnswer> {
  if (!(await loadIndex(ask.base))) return null
  const keys = tripTiles(ask)
  if (!keys.length) return null
  if (keys.length > 180) return 'trip-too-long'
  await Promise.all([loadTiles(ask.base, keys), loadMatches(ask.base)])
  if (keys.some((key) => !tiles.has(key))) return (await newerBuild(ask.base)) ? trip(ask) : null
  const net = assemble(keys.map((key) => tiles.get(key)!))
  tiles.clear()
  // Avoid matching every distant station in Quebec against the edge of our network.
  const covered = new Set(keys)
  const stations = ask.stations.filter((s) => covered.has(tileKey(...tileOf(s.lat, s.lon))))
  return routeTrip(net, { ...ask, stations }, matches)
}

// Only the latest question is answered: while the tiles load, the person may have moved on.
let waiting: MeasureAsk | null = null
let busy = false
self.onmessage = async (event: MessageEvent<MeasureAsk | TripAsk>) => {
  if ('end' in event.data) {
    self.postMessage(await trip(event.data).catch(() => null))
    return
  }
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
      reply = { id: ask.id, from: ask.from, distances: null, retry: true }
    }
    self.postMessage(reply)
  }
  busy = false
}
