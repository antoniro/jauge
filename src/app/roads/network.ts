// The road network around the person, put together from tiles, and the one search that gives every station's road
// distance from where they start: the fastest route, as a GPS app picks it (docs/adr/0008).
//
// Runs in the worker (worker.ts) and in the build script (scripts/roads/build.mjs), which is why it imports with
// file extensions and nothing from the rest of the app.
import type { Trip, TripAsk, Leg } from './messages.ts'
import type { RawTile } from './tile.ts'
import { CLASS_MASK, FIRST_STREET_CLASS, HIGHWAY, ONEWAY, UNITS, chordM, neighbour, tileKey } from './tile.ts'

interface LatLon {
  lat: number
  lon: number
}

export interface Network {
  /** junctions */
  V: number
  lat: Int32Array
  lon: Int32Array
  /** junctions where a road leaves the area covered */
  border: Uint32Array
  /** edges, each from its first end `eu` to its second `ev` */
  E: number
  eu: Int32Array
  ev: Int32Array
  /** metres */
  len: Float32Array
  flags: Uint8Array
  /** km/h the route is chosen by */
  rate: Uint8Array
  /** the moves a car can make from each junction (CSR): edges `eid[k]` to `to[k]` for k in off[v]..off[v+1] */
  off: Uint32Array
  to: Int32Array
  eid: Int32Array
  /** where each tile's edges start in `eu`/`ev`: a station matched to a tile's edge when the tiles were built */
  firstEdge: Map<string, number>
  /** the edges near each cell of a coarse grid, to find the road next to a point */
  cells: Map<number, number[]>
}

/** Grid cells for finding the nearest road: 0.005 degree (about 500 m). */
const CELL = 0.005 * UNITS
const cellKey = (cx: number, cy: number) => cx * 100003 + cy

/** Puts tiles together. An edge to a tile that is not among them is left out. */
export function assemble(tiles: RawTile[]): Network {
  const firstVertex = new Map<string, number>()
  const firstEdge = new Map<string, number>()
  let V = 0
  let E = 0
  for (const t of tiles) {
    firstVertex.set(tileKey(t.x, t.y), V)
    firstEdge.set(tileKey(t.x, t.y), E)
    V += t.lat.length
    E += t.from.length
  }
  const lat = new Int32Array(V)
  const lon = new Int32Array(V)
  const eu = new Int32Array(E)
  const ev = new Int32Array(E)
  const len = new Float32Array(E)
  const flags = new Uint8Array(E)
  const rate = new Uint8Array(E)
  const borders: number[] = []
  for (const t of tiles) {
    const v0 = firstVertex.get(tileKey(t.x, t.y))!
    const e0 = firstEdge.get(tileKey(t.x, t.y))!
    lat.set(t.lat, v0)
    lon.set(t.lon, v0)
    flags.set(t.flags, e0)
    rate.set(t.rate, e0)
    for (const b of t.border) borders.push(v0 + b)
    for (let e = 0; e < t.from.length; e++) {
      eu[e0 + e] = v0 + t.from[e]
      if (t.toTile[e] < 0) ev[e0 + e] = v0 + t.to[e]
      else {
        const [dx, dy] = neighbour(t.toTile[e])
        const base = firstVertex.get(tileKey(t.x + dx, t.y + dy))
        ev[e0 + e] = base == null ? -1 : base + t.to[e]
      }
    }
    len.set(t.extra, e0)
  }
  // lengths once every junction is placed: the chord, plus what the tile says the road adds to it
  for (let e = 0; e < E; e++) {
    const u = eu[e]
    const w = ev[e]
    if (w >= 0) len[e] += Math.round(chordM(lat[u], lon[u], lat[w], lon[w]))
  }

  const { off, to, eid } = moves(V, eu, ev, flags)

  const cells = new Map<number, number[]>()
  for (let e = 0; e < E; e++) {
    if (ev[e] < 0) continue
    const a = eu[e]
    const b = ev[e]
    const x1 = Math.floor(Math.max(lon[a], lon[b]) / CELL)
    const y1 = Math.floor(Math.max(lat[a], lat[b]) / CELL)
    for (let cx = Math.floor(Math.min(lon[a], lon[b]) / CELL); cx <= x1; cx++)
      for (let cy = Math.floor(Math.min(lat[a], lat[b]) / CELL); cy <= y1; cy++) {
        const key = cellKey(cx, cy)
        const list = cells.get(key)
        if (list) list.push(e)
        else cells.set(key, [e])
      }
  }
  return { V, lat, lon, border: Uint32Array.from(borders), E, eu, ev, len, flags, rate, off, to, eid, firstEdge, cells }
}

function moves(V: number, eu: Int32Array, ev: Int32Array, flags: Uint8Array) {
  const E = eu.length
  // the moves: along each edge, and back unless it is one-way
  const off = new Uint32Array(V + 1)
  for (let e = 0; e < E; e++) {
    if (ev[e] < 0 || eu[e] < 0) continue
    off[eu[e] + 1]++
    if (!(flags[e] & ONEWAY)) off[ev[e] + 1]++
  }
  for (let v = 0; v < V; v++) off[v + 1] += off[v]
  const fill = off.slice(0, V)
  const to = new Int32Array(off[V])
  const eid = new Int32Array(off[V])
  for (let e = 0; e < E; e++) {
    if (ev[e] < 0 || eu[e] < 0) continue
    let k = fill[eu[e]]++
    to[k] = ev[e]
    eid[k] = e
    if (!(flags[e] & ONEWAY)) {
      k = fill[ev[e]]++
      to[k] = eu[e]
      eid[k] = e
    }
  }

  return { off, to, eid }
}

/** A point put on the road: edge `e`, `t` of the way from its first end to its second, `offM` metres from the point. */
export interface Snap {
  e: number
  t: number
  offM: number
}

/** How far from a street a person or a station can be for a motorway beside them to be ignored. */
export const STREET_WITHIN_M = 150
/** A point farther than this from any road is not on the network: its distance stays estimated. */
export const OFF_ROAD_M = 2000

/**
 * The nearest road to a point, on the straight chord of its edges. Motorways and expressways only when no other road
 * is within 150 m: someone standing beside the autoroute is on the street next to it. Null when no road is near
 * (within about 3 km).
 */
export function snap(net: Network, p: LatLon): Snap | null {
  const street = nearest(net, p, true)
  return street && street.offM <= STREET_WITHIN_M ? street : (nearest(net, p, false) ?? street)
}

function nearest(net: Network, p: LatLon, streetsOnly: boolean): Snap | null {
  const plat = p.lat * UNITS
  const plon = p.lon * UNITS
  // metres per unit, around the point
  const ky = 1.11195
  const kx = ky * Math.cos((p.lat * Math.PI) / 180)
  const cx = Math.floor(plon / CELL)
  const cy = Math.floor(plat / CELL)
  let best: Snap | null = null
  // rings of cells outward; a ring further out cannot hold a road closer than one already found in a nearer ring
  for (let r = 0; r <= 6; r++) {
    if (best && best.offM < (r - 1) * CELL * Math.min(kx, ky)) break
    for (let x = cx - r; x <= cx + r; x++)
      for (let y = cy - r; y <= cy + r; y++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue
        for (const e of net.cells.get(cellKey(x, y)) ?? []) {
          if (streetsOnly && (net.flags[e] & CLASS_MASK) < FIRST_STREET_CLASS) continue
          const a = net.eu[e]
          const b = net.ev[e]
          const ax = (net.lon[a] - plon) * kx
          const ay = (net.lat[a] - plat) * ky
          const dx = (net.lon[b] - plon) * kx - ax
          const dy = (net.lat[b] - plat) * ky - ay
          const L = dx * dx + dy * dy
          const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0
          const offM = Math.hypot(ax + t * dx, ay + t * dy)
          if (!best || offM < best.offM) best = { e, t, offM }
        }
      }
  }
  return best
}

/** A station's road distance: the length of the fastest route to it, and how much of it is highway driving. */
export interface Reached {
  km: number
  highwayKm: number
}

/** The service road classes: a station's own lane, often drawn one-way. */
const SERVICE_CLASS = 13
/** Faster than any road is driven, km/h: a route out of the area covered cannot be quicker than this. */
const TOP_KMH = 120
/** Leaving the area and coming back in closer than this, in metres, is turning around, not going around. */
const U_TURN_M = 500

/**
 * The fastest route from `start` to each target, by the speeds in the tiles. A target is null when no route was
 * found among the tiles given, or when a route through a road leaving the area covered (Quebec) might be faster:
 * the tiles do not know the roads out there, so the answer would be a guess.
 * A station on a one-way service road (its own lane) is reached from either end: people drive in from the street.
 */
export function measure(net: Network, start: Snap, targets: (Snap | null)[]): (Reached | null)[] {
  return search(net, start, targets).map((r) => r && { km: r.km, highwayKm: r.highwayKm })
}

/** Stops past this detour never appear in the UI (max selectable is 30 min), so skip tracing their paths. */
const MAX_STOP_PATH_MIN = 35
/** Simplification tolerance for stop paths, in degrees (~25 m): keeps every real turn while trimming straight highway nodes. */
const PATH_TOLERANCE_DEG = 0.00025

function trace(net: Network, previous: Int32Array, start: number, reverse: boolean): [number, number][] {
  const out: [number, number][] = []
  for (let v = start; v >= 0; v = previous[v]) out.push([net.lon[v] / UNITS, net.lat[v] / UNITS])
  if (reverse) out.reverse()
  return out
}

function simplify(points: [number, number][], eps: number): [number, number][] {
  if (points.length <= 2) return points
  const keep = new Uint8Array(points.length)
  keep[0] = 1
  keep[points.length - 1] = 1
  const eps2 = eps * eps
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = points[a]
    const [bx, by] = points[b]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    let best = -1
    let maxD2 = eps2
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i]
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
      const ex = px - (ax + t * dx)
      const ey = py - (ay + t * dy)
      const d2 = ex * ex + ey * ey
      if (d2 > maxD2) {
        maxD2 = d2
        best = i
      }
    }
    if (best >= 0) {
      keep[best] = 1
      stack.push([a, best], [best, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

interface SearchTrace {
  previous: Int32Array
  via: Int32Array
}

/** A trip uses the same search twice, keeping the predecessor tree so both the direct route and each stop's route can be drawn. */
function search(net: Network, start: Snap, targets: (Snap | null)[], trip?: SearchTrace): (Leg | null)[] {
  const { V, eu, ev, len, flags, rate, off, to, eid } = net
  const previous = trip?.previous
  const time = (e: number) => len[e] / rate[e]
  const cost = new Float64Array(V).fill(Infinity)
  const dist = new Float64Array(V)
  const fast = new Float64Array(V)
  const done = new Uint8Array(V)
  const heap = new Heap()
  const isFast = (e: number) => (flags[e] & HIGHWAY ? 1 : 0)

  // leaving the start along its edge: forward, and backward unless it is one-way, or put at its very start (then
  // the junction itself, with every road from it)
  const s = start.e
  const seed = (v: number, part: number) => {
    const c = time(s) * part
    if (c < cost[v]) {
      cost[v] = c
      dist[v] = len[s] * part
      fast[v] = len[s] * part * isFast(s)
      heap.push(c, v)
    }
  }
  seed(ev[s], 1 - start.t)
  if (!(flags[s] & ONEWAY) || start.t === 0) seed(eu[s], start.t)

  // stop once both ends of every target's edge are settled
  const wanted = new Set<number>()
  for (const t of targets)
    if (t) {
      wanted.add(eu[t.e])
      if (ev[t.e] >= 0) wanted.add(ev[t.e])
    }
  let left = wanted.size
  // Trips compare only drives on the Quebec network. For nearby searches we still withhold
  // a distance if a shortcut outside the network could be quicker.
  const border = trip ? new Uint32Array(0) : net.border
  const borderAt = new Set(border)
  const borders: number[] = []
  while (heap.size && left) {
    const u = heap.pop()
    if (done[u]) continue
    done[u] = 1
    if (wanted.has(u)) left--
    if (borderAt.has(u)) borders.push(u)
    for (let k = off[u]; k < off[u + 1]; k++) {
      const v = to[k]
      const e = eid[k]
      const c = cost[u] + time(e)
      if (c < cost[v]) {
        if (previous) previous[v] = u
        cost[v] = c
        dist[v] = dist[u] + len[e]
        fast[v] = fast[u] + len[e] * isFast(e)
        heap.push(c, v)
      }
    }
  }

  // The soonest a route could come back into the area at each border junction `c`, having left it at another one
  // `b` it reached: out there it is counted at the fastest speed there is, in a straight line. Out and straight back
  // in (the other side of a divided road) is a U-turn, not a way around.
  const back = Array.from(border, (c) => {
    let soonest = Infinity
    for (const b of borders) {
      const outM = chordM(net.lat[b], net.lon[b], net.lat[c], net.lon[c])
      if (outM >= U_TURN_M) soonest = Math.min(soonest, cost[b] + outM / TOP_KMH)
    }
    return soonest
  })
  /**
   * Could a route that comes back in at a border junction and drives on to junction `at` beat `best`? From there,
   * at least what our own route gains between that junction and `at` (or the straight line, whichever is longer).
   */
  const outsideFaster = (best: number, at: number) =>
    border.some((c, i) => {
      const on = Math.max(chordM(net.lat[c], net.lon[c], net.lat[at], net.lon[at]) / TOP_KMH, best - cost[c])
      return back[i] + on < best
    })

  return targets.map((target, i) => {
    if (!target) return null
    const e = target.e
    const twoWay = !(flags[e] & ONEWAY) || (!trip && (flags[e] & CLASS_MASK) === SERVICE_CLASS)
    let best = { via: -1, cost: Infinity, m: 0, fastM: 0 }
    const via = (v: number, part: number) => {
      const c = cost[v] + time(e) * part
      if (c < best.cost)
        best = { via: v, cost: c, m: dist[v] + len[e] * part, fastM: fast[v] + len[e] * part * isFast(e) }
    }
    via(eu[e], target.t)
    // against a one-way only from its very end: the station is at that junction
    if (twoWay || target.t === 1) via(ev[e], 1 - target.t)
    // on the start's own edge: straight along it, when its direction allows
    if (e === s && (target.t >= start.t || twoWay)) {
      const part = Math.abs(target.t - start.t)
      if (time(e) * part < best.cost)
        best = { via: -1, cost: time(e) * part, m: len[e] * part, fastM: len[e] * part * isFast(e) }
    }
    if (best.cost === Infinity) return null
    if (outsideFaster(best.cost, net.eu[e])) return null
    if (trip) trip.via[i] = best.via
    // Edge cost is metres divided by km/h.
    return { km: best.m / 1000, highwayKm: best.fastM / 1000, minutes: (best.cost * 60) / 1000 }
  })
}

/** Where each station meets its road, worked out when the tiles were built: [tile, edge in it, along, lat, lon]. */
export type Matches = Record<string, [string, number, number, number, number]>

/**
 * The road distance of each station from `from`, or null when `from` is off the roads. A station is put on the road
 * it was matched to when the tiles were built, if it has not moved since and that road is all there, else on the
 * nearest road; farther than OFF_ROAD_M from any, it has no road distance. Starting at a station (in a place), the
 * start is put where that station is: its distance to itself is 0, and it is the reference every other is compared to.
 */
export function measureFrom(
  net: Network,
  from: LatLon,
  stations: { id: string; lat: number; lon: number }[],
  matches: Matches | null,
): (Reached | null)[] | null {
  const targets = stationSnaps(net, stations, matches)
  const own = stations.findIndex((s) => s.lat === from.lat && s.lon === from.lon)
  const start = targets[own] ?? snap(net, from)
  if (!start || start.offM > OFF_ROAD_M) return null
  return measure(net, start, targets)
}

function stationSnaps(net: Network, stations: TripAsk['stations'], matches: Matches | null) {
  return stations.map(({ id, lat, lon }): Snap | null => {
    const match = matches?.[id]
    if (match && match[3] === lat && match[4] === lon) {
      const first = net.firstEdge.get(match[0])
      if (first != null && net.ev[first + match[1]] >= 0) return { e: first + match[1], t: match[2], offM: 0 }
    }
    const at = snap(net, { lat, lon })
    return at && at.offM <= OFF_ROAD_M ? at : null
  })
}

/** All stops in two searches, even on divided highways. Reading the roads backwards from the destination gives
 * the station-to-destination legs, including which end of a one-way the driver may leave from. */
export function routeTrip(net: Network, { from, end, stations }: TripAsk, matches: Matches | null): Trip | null {
  const targets = stationSnaps(net, stations, matches)
  const endpoint = (p: LatLon) => targets[stations.findIndex((s) => s.lat === p.lat && s.lon === p.lon)] ?? snap(net, p)
  const start = endpoint(from)
  const finish = endpoint(end)
  if (!start || !finish || start.offM > OFF_ROAD_M || finish.offM > OFF_ROAD_M) return null
  const forwardTrace: SearchTrace = {
    previous: new Int32Array(net.V).fill(-1),
    via: new Int32Array(targets.length + 1).fill(-1),
  }
  const [direct, ...out] = search(net, start, [finish, ...targets], forwardTrace)
  if (!direct) return null
  const startPoint: [number, number] = [from.lon, from.lat]
  const endPoint: [number, number] = [end.lon, end.lat]
  const path: Trip['path'] = [startPoint, ...trace(net, forwardTrace.previous, forwardTrace.via[0], true), endPoint]

  const reverse = { ...net, eu: net.ev, ev: net.eu, ...moves(net.V, net.ev, net.eu, net.flags) }
  const flip = (s: Snap) => ({ ...s, t: 1 - s.t })
  const backTrace: SearchTrace = {
    previous: new Int32Array(net.V).fill(-1),
    via: new Int32Array(targets.length).fill(-1),
  }
  const back = search(
    reverse,
    flip(finish),
    targets.map((t) => t && flip(t)),
    backTrace,
  )
  const stops: Trip['stops'] = []
  stations.forEach(({ id, lat, lon }, i) => {
    const to = out[i],
      onward = back[i]
    if (!to || !onward) return
    let stopPath: [number, number][] | undefined
    if (to.minutes + onward.minutes - direct.minutes <= MAX_STOP_PATH_MIN) {
      const stationPoint: [number, number] = [lon, lat]
      const leg1 = simplify(
        [startPoint, ...trace(net, forwardTrace.previous, forwardTrace.via[i + 1], true), stationPoint],
        PATH_TOLERANCE_DEG,
      )
      const leg2 = simplify(
        [stationPoint, ...trace(net, backTrace.previous, backTrace.via[i], false), endPoint],
        PATH_TOLERANCE_DEG,
      )
      stopPath = [...leg1, ...leg2.slice(1)]
    }
    stops.push({ id, to, onward, ...(stopPath ? { path: stopPath } : {}) })
  })
  return { direct, path, stops }
}

/** A binary min-heap of junctions by cost. */
class Heap {
  private keys: number[] = []
  private values: number[] = []
  get size() {
    return this.keys.length
  }
  push(key: number, value: number) {
    const { keys, values } = this
    let i = keys.length
    keys.push(key)
    values.push(value)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (keys[parent] <= key) break
      keys[i] = keys[parent]
      values[i] = values[parent]
      i = parent
    }
    keys[i] = key
    values[i] = value
  }
  pop() {
    const { keys, values } = this
    const top = values[0]
    const lastKey = keys.pop()!
    const lastValue = values.pop()!
    const n = keys.length
    if (n) {
      let i = 0
      for (;;) {
        let child = 2 * i + 1
        if (child >= n) break
        if (child + 1 < n && keys[child + 1] < keys[child]) child++
        if (keys[child] >= lastKey) break
        keys[i] = keys[child]
        values[i] = values[child]
        i = child
      }
      keys[i] = lastKey
      values[i] = lastValue
    }
    return top
  }
}
