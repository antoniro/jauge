// Cuts the graph (graph.mjs) into the tiles the app downloads, in the format src/app/roads/tile.ts reads.
// Format: docs/roads.md.
import { FORMAT, HIGHWAY, ONEWAY, TILE_DEG, UNITS, chordM, tileKey } from '../../src/app/roads/tile.ts'

const TILE = TILE_DEG * UNITS

class Writer {
  bytes = []
  varint(n) {
    if (!Number.isInteger(n) || n < 0) throw new Error(`not a varint: ${n}`)
    while (n >= 128) {
      this.bytes.push((n % 128) | 128)
      n = Math.floor(n / 128)
    }
    this.bytes.push(n)
  }
  zigzag(n) {
    this.varint(n >= 0 ? 2 * n : -2 * n - 1)
  }
  byte(n) {
    this.bytes.push(n)
  }
}

/** Interleaves the bits of x and y, so that junctions close on the map are close in the tile (and compress well). */
function zOrder(x, y) {
  let z = 0
  for (let bit = 0; bit < 16; bit++) z += ((x >> bit) & 1) * 2 ** (2 * bit) + ((y >> bit) & 1) * 2 ** (2 * bit + 1)
  return z
}

/**
 * The graph's tiles: Map "x_y" → { x, y, bytes (not compressed), vertices, edges }, and for each edge of the graph
 * where it went: `edgeAt[e]` = [tile key, index of the edge in that tile].
 */
export function cutTiles(g) {
  const tileX = (v) => Math.floor(g.lon[v] / TILE)
  const tileY = (v) => Math.floor(g.lat[v] / TILE)
  const tiles = new Map()
  for (let v = 0; v < g.V; v++) {
    const key = tileKey(tileX(v), tileY(v))
    let t = tiles.get(key)
    if (!t) tiles.set(key, (t = { x: tileX(v), y: tileY(v), verts: [] }))
    t.verts.push(v)
  }
  const local = new Int32Array(g.V)
  for (const t of tiles.values()) {
    t.verts.sort(
      (a, b) =>
        zOrder(g.lon[a] - t.x * TILE, g.lat[a] - t.y * TILE) - zOrder(g.lon[b] - t.x * TILE, g.lat[b] - t.y * TILE) ||
        a - b,
    )
    t.verts.forEach((v, i) => (local[v] = i))
    t.out = t.verts.map(() => [])
  }
  // an edge is stored in the tile of its first end
  for (let e = 0; e < g.E; e++) tiles.get(tileKey(tileX(g.eu[e]), tileY(g.eu[e]))).out[local[g.eu[e]]].push(e)

  const edgeAt = new Array(g.E)
  const out = new Map()
  for (const [key, t] of tiles) {
    const w = new Writer()
    const edges = t.out.flat()
    const borders = t.verts.flatMap((v, i) => (g.border[v] ? [i] : []))
    w.varint(FORMAT)
    w.varint(t.verts.length)
    w.varint(edges.length)
    w.varint(borders.length)
    let la = t.y * TILE
    let lo = t.x * TILE
    for (const v of t.verts) {
      w.zigzag(g.lat[v] - la)
      w.zigzag(g.lon[v] - lo)
      la = g.lat[v]
      lo = g.lon[v]
    }
    for (const list of t.out) w.varint(list.length)
    for (const e of edges) w.byte(g.cls[e] | (g.oneway[e] ? ONEWAY : 0) | (g.fast[e] ? HIGHWAY : 0))
    for (const e of edges) w.byte(Math.max(1, Math.min(255, Math.round(g.rate[e]))))
    for (const e of edges) {
      const u = g.eu[e]
      const v = g.ev[e]
      const dx = tileX(v) - t.x
      const dy = tileY(v) - t.y
      if (dx === 0 && dy === 0) {
        const delta = local[v] - local[u]
        w.varint(2 * (delta >= 0 ? 2 * delta : -2 * delta - 1))
      } else {
        // edges are at most a kilometre long: their other end is in this tile or one next to it
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) throw new Error(`edge ${e} reaches past the next tile`)
        w.varint(2 * ((dy + 1) * 3 + (dx + 1)) + 1)
        w.varint(local[v])
      }
    }
    for (const e of edges) {
      const u = g.eu[e]
      const v = g.ev[e]
      w.varint(Math.max(0, Math.round(g.len[e]) - Math.round(chordM(g.lat[u], g.lon[u], g.lat[v], g.lon[v]))))
    }
    let previous = 0
    for (const i of borders) {
      w.varint(i - previous)
      previous = i
    }
    edges.forEach((e, i) => (edgeAt[e] = [key, i]))
    out.set(key, { x: t.x, y: t.y, bytes: Uint8Array.from(w.bytes), vertices: t.verts.length, edges: edges.length })
  }
  return { tiles: out, edgeAt }
}
