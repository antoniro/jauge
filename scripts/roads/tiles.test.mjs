import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assemble } from '../../src/app/roads/network.ts'
import { HIGHWAY, ONEWAY, decodeTile } from '../../src/app/roads/tile.ts'
import { metres } from './graph.mjs'
import { cutTiles } from './tiles.mjs'

/** A small graph across four tiles (the corner of 0.25° tiles at 46.25, -74.5), with every kind of edge. */
function graph() {
  const points = [
    [46.2495, -74.5005], // 0: south-west tile
    [46.2495, -74.4995], // 1: south-east tile
    [46.2505, -74.4995], // 2: north-east tile
    [46.2505, -74.5005], // 3: north-west tile
    [46.249, -74.501], // 4: south-west tile
  ]
  const lat = Int32Array.from(points, ([la]) => Math.round(la * 1e5))
  const lon = Int32Array.from(points, ([, lo]) => Math.round(lo * 1e5))
  const edges = [
    [0, 1, 2, 0, 1, 90], // motorway-class, one-way, to the tile east
    [1, 2, 11, 0, 0, 25], // to the tile north
    [2, 3, 11, 0, 0, 25],
    [3, 0, 13, 1, 0, 15], // a one-way service road
    [4, 0, 11, 0, 0, 25], // inside one tile
    [4, 2, 4, 0, 1, 65], // diagonal neighbour
  ]
  const len = edges.map(([u, v], i) => metres(lat[u], lon[u], lat[v], lon[v]) + i * 7)
  return {
    V: points.length,
    lat,
    lon,
    border: Uint8Array.from([0, 0, 1, 0, 0]),
    E: edges.length,
    eu: Int32Array.from(edges, (e) => e[0]),
    ev: Int32Array.from(edges, (e) => e[1]),
    len: Float64Array.from(len),
    cls: Uint8Array.from(edges, (e) => e[2]),
    oneway: Uint8Array.from(edges, (e) => e[3]),
    fast: Uint8Array.from(edges, (e) => e[4]),
    rate: Float64Array.from(edges, (e) => e[5]),
  }
}

test('tiles read back as the graph they were cut from', () => {
  const g = graph()
  const { tiles, edgeAt } = cutTiles(g)
  assert.equal(tiles.size, 4)
  const net = assemble([...tiles.values()].map((t) => decodeTile(t.bytes, t.x, t.y)))
  assert.equal(net.V, g.V)
  assert.equal(net.E, g.E)
  // the same junctions, wherever the tiles put them
  const at = (la, lo) => [...net.lat].findIndex((x, i) => x === la && net.lon[i] === lo)
  const vertex = Array.from({ length: g.V }, (_, v) => at(g.lat[v], g.lon[v]))
  assert.ok(vertex.every((v) => v >= 0))
  for (let e = 0; e < g.E; e++) {
    const [key, i] = edgeAt[e]
    const k = net.firstEdge.get(key) + i
    assert.equal(net.eu[k], vertex[g.eu[e]], `edge ${e} starts where it did`)
    assert.equal(net.ev[k], vertex[g.ev[e]], `edge ${e} ends where it did`)
    assert.ok(Math.abs(net.len[k] - g.len[e]) <= 1, `edge ${e}: ${net.len[k]} m, was ${g.len[e]}`)
    assert.equal(net.flags[k] & 15, g.cls[e])
    assert.equal(!!(net.flags[k] & ONEWAY), !!g.oneway[e])
    assert.equal(!!(net.flags[k] & HIGHWAY), !!g.fast[e])
    assert.equal(net.rate[k], Math.round(g.rate[e]))
  }
  assert.deepEqual([...net.border], [vertex[2]])
})

test('an edge to a tile that is not loaded is left out', () => {
  const { tiles } = cutTiles(graph())
  const one = [...tiles.values()].find((t) => t.x === -299 && t.y === 184)
  const net = assemble([decodeTile(one.bytes, one.x, one.y)])
  assert.ok([...net.ev].some((v) => v < 0))
  assert.equal(net.off[net.V], [...net.ev].filter((v) => v >= 0).length * 2)
})
