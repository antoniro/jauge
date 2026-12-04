import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildGraph, insideRings, metres, parsePoly } from './graph.mjs'

/** Roads as read_osm.py gives them: each a list of [node id, lat, lon] (degrees) and its tags. */
function roads(list) {
  const nodeIds = []
  const lat = []
  const lon = []
  const ways = []
  for (const [nodes, tags] of list) {
    ways.push([nodes.length, tags])
    for (const [id, la, lo] of nodes) {
      nodeIds.push(id)
      lat.push(Math.round(la * 1e5))
      lon.push(Math.round(lo * 1e5))
    }
  }
  return { ways, nodeIds: Float64Array.from(nodeIds), lat: Int32Array.from(lat), lon: Int32Array.from(lon) }
}
const A = [1, 46.0, -72.0]
const B = [2, 46.0, -71.99]
const C = [3, 46.0, -71.98]
const D = [4, 46.01, -71.99]
const mid = [5, 46.0, -71.995]
const options = { minPiece: 1 }

test('junctions are where roads meet or end; the nodes in between only add length', () => {
  const g = buildGraph(
    roads([
      [[A, mid, B, C], { highway: 'residential' }],
      [[B, D], { highway: 'residential' }],
    ]),
    new Map(),
    options,
  )
  assert.equal(g.V, 4) // A, B, C, D
  assert.equal(g.E, 3)
  const ab = metres(A[1] * 1e5, A[2] * 1e5, B[1] * 1e5, B[2] * 1e5)
  assert.ok(Math.abs(g.len[0] - ab) < 0.01)
  assert.equal(g.rate[0], 25)
})

test('one-way against the drawing is turned around, so every edge runs the way it is driven', () => {
  const g = buildGraph(roads([[[A, B], { highway: 'residential', oneway: '-1' }]]), new Map(), options)
  assert.equal(g.oneway[0], 1)
  assert.deepEqual([g.lon[g.eu[0]], g.lon[g.ev[0]]], [Math.round(B[2] * 1e5), Math.round(A[2] * 1e5)])
})

test('a bollard cuts the road: nothing passes through it', () => {
  const g = buildGraph(
    roads([[[A, mid, B], { highway: 'residential' }]]),
    new Map([[5, { barrier: 'bollard' }]]),
    options,
  )
  assert.equal(g.E, 2)
  assert.notEqual(g.ev[0], g.eu[1])
  assert.notEqual(g.eu[0], g.ev[1])
})

test('a traffic light makes its edges slower to choose, not longer', () => {
  const plain = buildGraph(roads([[[A, mid, B], { highway: 'primary' }]]), new Map(), options)
  const lit = buildGraph(
    roads([[[A, mid, B], { highway: 'primary' }]]),
    new Map([[5, { highway: 'traffic_signals' }]]),
    options,
  )
  assert.equal(lit.len[0], plain.len[0])
  const seconds = (g) => g.len[0] / (g.rate[0] / 3.6)
  assert.ok(Math.abs(seconds(lit) - seconds(plain) - 2) < 1e-9)
})

test('long roads are cut at the first node a kilometre or more along', () => {
  const far = [9, 46.0, -71.97] // A to far: 2,3 km, in segments of 386, 386, 772 and 772 m
  const g = buildGraph(roads([[[A, far], { highway: 'secondary' }]]), new Map(), options)
  assert.equal(g.E, 1) // a single straight segment has no node to cut it at
  const g2 = buildGraph(roads([[[A, mid, B, C, far], { highway: 'secondary' }]]), new Map(), options)
  assert.deepEqual([...g2.len].map(Math.round), [1545, 772])
})

test('highway driving is a road driven at 60 km/h or more', () => {
  const g = buildGraph(
    roads([
      [[A, B], { highway: 'secondary', maxspeed: '90' }],
      [[B, C], { highway: 'secondary', maxspeed: '70' }],
    ]),
    new Map(),
    options,
  )
  assert.deepEqual([...g.fast], [1, 0])
})

test('roads leaving the area are cut where they leave, and that junction is a border', () => {
  const rings = parsePoly('area\n1\n -72.5 45.5\n -71.985 45.5\n -71.985 46.5\n -72.5 46.5\nEND\nEND\n')
  const g = buildGraph(
    roads([
      [[A, B, C], { highway: 'primary' }],
      [[B, D], { highway: 'residential' }],
    ]),
    new Map(),
    { ...options, inside: insideRings(rings) },
  )
  assert.equal(g.V, 3) // A, B, D: C is outside
  assert.equal(g.E, 2)
  assert.deepEqual([...g.border], [0, 1, 0])
})

test('small pieces cut off from the rest are dropped', () => {
  const g = buildGraph(
    roads([
      [[A, B, C], { highway: 'primary' }],
      [[B, D], { highway: 'residential' }],
      [
        [
          [7, 47, -70],
          [8, 47.001, -70],
        ],
        { highway: 'service' },
      ],
    ]),
    new Map(),
    { minPiece: 3 },
  )
  assert.equal(g.V, 4)
})

test('an outline with a hole leaves the hole out', () => {
  const inside = insideRings(
    parsePoly('area\n1\n 0 0\n 10 0\n 10 10\n 0 10\nEND\n!2\n 4 4\n 6 4\n 6 6\n 4 6\nEND\nEND\n'),
  )
  assert.equal(inside(2e5, 2e5), true)
  assert.equal(inside(5e5, 5e5), false)
  assert.equal(inside(11e5, 5e5), false)
})
