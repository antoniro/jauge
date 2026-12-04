// Turns the roads read from OpenStreetMap (read_osm.py) into a junction-to-junction graph a car can drive on.
// Which roads, which way and how fast: profile.mjs. Pure functions over arrays, tested in graph.test.mjs.
import { TRAFFIC_LIGHT_SECONDS, HIGHWAY_FROM_KMH, carWay, isTrafficLight, stopsCars } from './profile.mjs'

const EARTH_M = 6371000
const RAD = Math.PI / 180 / 1e5

/** Metres between two positions in 1e-5 degrees, along the Earth. */
export function metres(lat1, lon1, lat2, lon2) {
  const h =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.sqrt(Math.min(1, h)))
}

/**
 * The graph a car drives on.
 *
 * `roads`: { ways: [[node count, tags]], nodeIds, lat, lon } (node ids and positions of every way, one after the
 * other, in 1e-5 degrees), `nodes`: Map of node id → tags for barriers and traffic lights.
 * Options:
 *   maxEdgeM   long roads are cut into edges no longer than this, so that a point is put on the road next to it and
 *              not on the straight line between two far junctions
 *   minPiece   pieces of road with fewer junctions than this, cut off from everything else, are dropped (a closed
 *              parking lot, a private estate whose gate is the only way in)
 *   inside     (lat, lon) → whether a position is in the area covered; roads outside it are dropped, and the
 *              junction where one leaves is marked as a border
 *
 * Returns { V, lat, lon, border, E, eu, ev, len, cls, oneway, fast, rate }: junctions, and edges from eu to ev
 * (one-way ones in their driving direction), with their length in metres, road type, whether they count as
 * highway driving, and the speed a route is chosen by (km/h, with traffic lights' seconds folded in).
 */
export function buildGraph(roads, nodes, { maxEdgeM = 1000, minPiece = 50, inside = null } = {}) {
  const { ways, nodeIds, lat, lon } = roads
  const stops = new Set()
  const lights = new Set()
  for (const [id, tags] of nodes) {
    if (stopsCars(tags)) stops.add(id)
    else if (isTrafficLight(tags)) lights.add(id)
  }

  // the roads a car can use, and how many of them each node is on
  const kept = []
  const uses = new Map()
  let at = 0
  for (const [count, tags] of ways) {
    const rules = carWay(tags)
    if (rules) {
      kept.push({ at, count, rules })
      for (let i = at; i < at + count; i++) uses.set(nodeIds[i], (uses.get(nodeIds[i]) ?? 0) + 1)
    }
    at += count
  }

  // junctions: where roads meet or end, and where a barrier stops cars (each road reaching it ends there on its
  // own, so nothing passes through it)
  const vertexOf = new Map()
  const vlat = []
  const vlon = []
  const vertex = (i) => {
    const id = nodeIds[i]
    if (stops.has(id)) {
      vlat.push(lat[i])
      vlon.push(lon[i])
      return vlat.length - 1
    }
    let v = vertexOf.get(id)
    if (v == null) {
      v = vlat.length
      vertexOf.set(id, v)
      vlat.push(lat[i])
      vlon.push(lon[i])
    }
    return v
  }

  const eu = []
  const ev = []
  const len = []
  const cls = []
  const oneway = []
  const fast = []
  const rate = []
  for (const { at, count, rules } of kept) {
    let fromV = vertex(at)
    let m = 0
    let sinceCut = 0
    let lightsOn = lights.has(nodeIds[at]) ? 0.5 : 0
    for (let i = at + 1; i < at + count; i++) {
      const step = metres(lat[i - 1], lon[i - 1], lat[i], lon[i])
      m += step
      sinceCut += step
      const id = nodeIds[i]
      const last = i === at + count - 1
      const junction = last || uses.get(id) > 1 || stops.has(id) || sinceCut >= maxEdgeM
      if (!junction) {
        if (lights.has(id)) lightsOn += 1
        continue
      }
      const toV = vertex(i)
      if (lights.has(id)) lightsOn += 0.5
      if (toV !== fromV && m > 0) {
        const reversed = rules.oneway === -1
        eu.push(reversed ? toV : fromV)
        ev.push(reversed ? fromV : toV)
        len.push(m)
        cls.push(rules.cls)
        oneway.push(rules.oneway !== 0 ? 1 : 0)
        fast.push(rules.speed >= HIGHWAY_FROM_KMH ? 1 : 0)
        // seconds at the lights make the edge slower to choose
        const seconds = m / (rules.rate / 3.6) + lightsOn * TRAFFIC_LIGHT_SECONDS
        rate.push((m / seconds) * 3.6)
      }
      // past a barrier the road starts again from its own dead end
      fromV = stops.has(id) ? vertex(i) : toV
      m = 0
      sinceCut = 0
      lightsOn = lights.has(id) ? 0.5 : 0
    }
  }

  let V = vlat.length
  let E = eu.length
  const keepV = new Uint8Array(V).fill(1)
  const border = new Uint8Array(V)
  // roads outside the area: dropped, and the junction where one leaves it is a border
  if (inside) {
    for (let v = 0; v < V; v++) keepV[v] = inside(vlat[v], vlon[v]) ? 1 : 0
    for (let e = 0; e < E; e++) {
      if (keepV[eu[e]] && !keepV[ev[e]]) border[eu[e]] = 1
      if (keepV[ev[e]] && !keepV[eu[e]]) border[ev[e]] = 1
    }
  }
  // pieces cut off from the rest, whichever way they are driven
  const parent = Int32Array.from({ length: V }, (_, v) => v)
  const root = (v) => {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]]
    return v
  }
  for (let e = 0; e < E; e++) {
    if (!keepV[eu[e]] || !keepV[ev[e]]) continue
    const a = root(eu[e])
    const b = root(ev[e])
    if (a !== b) parent[a] = b
  }
  const size = new Int32Array(V)
  for (let v = 0; v < V; v++) if (keepV[v]) size[root(v)]++
  for (let v = 0; v < V; v++) if (keepV[v] && size[root(v)] < minPiece) keepV[v] = 0

  const newId = new Int32Array(V).fill(-1)
  let n = 0
  for (let v = 0; v < V; v++) if (keepV[v]) newId[v] = n++
  const out = {
    V: n,
    lat: new Int32Array(n),
    lon: new Int32Array(n),
    border: new Uint8Array(n),
  }
  for (let v = 0; v < V; v++)
    if (keepV[v]) {
      out.lat[newId[v]] = vlat[v]
      out.lon[newId[v]] = vlon[v]
      out.border[newId[v]] = border[v]
    }
  const edges = []
  for (let e = 0; e < E; e++) if (keepV[eu[e]] && keepV[ev[e]]) edges.push(e)
  E = edges.length
  V = n
  return {
    ...out,
    E,
    eu: Int32Array.from(edges, (e) => newId[eu[e]]),
    ev: Int32Array.from(edges, (e) => newId[ev[e]]),
    len: Float64Array.from(edges, (e) => len[e]),
    cls: Uint8Array.from(edges, (e) => cls[e]),
    oneway: Uint8Array.from(edges, (e) => oneway[e]),
    fast: Uint8Array.from(edges, (e) => fast[e]),
    rate: Float64Array.from(edges, (e) => rate[e]),
  }
}

/** Geofabrik's .poly format: the outline of the area an extract covers. Returns its rings of [lon, lat]. */
export function parsePoly(text) {
  const rings = []
  let ring = null
  for (const raw of text.split('\n').slice(1)) {
    const line = raw.trim()
    if (!line) continue
    if (line === 'END') {
      if (ring) rings.push(ring)
      ring = null
      continue
    }
    if (!ring) {
      // a ring's name; one starting with "!" is a hole, which Quebec's outline has none of
      if (line.startsWith('!')) throw new Error('holes in the outline are not handled')
      ring = []
      continue
    }
    const [lon, lat] = line.split(/\s+/).map(Number)
    ring.push([lon, lat])
  }
  return rings
}

/** (lat, lon in 1e-5 degrees) → inside any of the rings? Even-odd rule. */
export function insideRings(rings) {
  return (lat5, lon5) => {
    const lat = lat5 / 1e5
    const lon = lon5 / 1e5
    let inside = false
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]
        const [xj, yj] = ring[j]
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
      }
    return inside
  }
}
