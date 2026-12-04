import { describe, expect, it } from 'vitest'
import type { RawTile } from './tile.ts'
import { HIGHWAY, ONEWAY } from './tile.ts'
import { assemble, measure, snap } from './network.ts'

// Small hand-made networks in one tile, around 46.1, -71.9. Positions are given in metres east and north of a corner.
const LAT0 = 46.1
const LON0 = -71.9
const KX = 1.11195 * Math.cos((LAT0 * Math.PI) / 180)
const place = (east: number, north: number) => ({
  lat: LAT0 + north / 1.11195 / 1e5,
  lon: LON0 + east / KX / 1e5,
})

type Road = [from: number, to: number, opts?: { cls?: number; kmh?: number; oneway?: boolean; highway?: boolean }]

/** A network from junctions (metres east, north) and roads between them, all in one tile. */
function network(junctions: [number, number][], roads: Road[], border: number[] = []) {
  const at = junctions.map(([e, n]) => place(e, n))
  const tile: RawTile = {
    x: Math.floor((LON0 * 1e5) / 25000),
    y: Math.floor((LAT0 * 1e5) / 25000),
    lat: Int32Array.from(at, (p) => Math.round(p.lat * 1e5)),
    lon: Int32Array.from(at, (p) => Math.round(p.lon * 1e5)),
    border: Uint32Array.from(border),
    from: Uint32Array.from(roads, ([u]) => u),
    toTile: Int8Array.from(roads, () => -1),
    to: Uint32Array.from(roads, ([, v]) => v),
    flags: Uint8Array.from(
      roads,
      ([, , o = {}]) => (o.cls ?? 11) | (o.oneway ? ONEWAY : 0) | (o.highway ? HIGHWAY : 0),
    ),
    rate: Uint8Array.from(roads, ([, , o = {}]) => o.kmh ?? 30),
    extra: new Uint32Array(roads.length),
  }
  return { net: assemble([tile]), at }
}

describe('the fastest route', () => {
  //   0 ---- 1 ---- 2        a street straight across (2 km at 30 km/h: 4 minutes)
  //    \            /
  //     3 -------- 4         a highway around (2,8 km at 90 km/h: under 2 minutes)
  const junctions: [number, number][] = [
    [0, 0],
    [1000, 0],
    [2000, 0],
    [0, -400],
    [2000, -400],
  ]
  const roads: Road[] = [
    [0, 1],
    [1, 2],
    [0, 3],
    [3, 4, { cls: 0, kmh: 90, highway: true }],
    [4, 2],
  ]

  it('is the one a GPS app picks, not the shortest', () => {
    const { net, at } = network(junctions, roads)
    const [toStation] = measure(net, snap(net, at[0])!, [snap(net, place(2000, 10))])
    expect(toStation!.km).toBeCloseTo(2.8, 2)
    expect(toStation!.highwayKm).toBeCloseTo(2, 2)
  })

  it('takes the street when the highway is too slow to be worth it', () => {
    const slow = roads.map(([u, v, o]): Road => [u, v, o?.highway ? { ...o, kmh: 40 } : o])
    const { net, at } = network(junctions, slow)
    const [toStation] = measure(net, snap(net, at[0])!, [snap(net, place(2000, 10))])
    expect(toStation!.km).toBeCloseTo(2, 2)
    expect(toStation!.highwayKm).toBe(0)
  })

  it('follows one-ways, the long way round when it has to', () => {
    // 0 -> 1 is one-way east; from 1 back to 0 the car must go round by 2
    const { net } = network(
      [
        [0, 0],
        [1000, 0],
        [500, 500],
      ],
      [
        [0, 1, { oneway: true }],
        [1, 2],
        [2, 0],
      ],
    )
    const [east, west] = [
      measure(net, snap(net, place(0, 0))!, [snap(net, place(1000, 0))])[0],
      measure(net, snap(net, place(1000, 0))!, [snap(net, place(0, 0))])[0],
    ]
    expect(east!.km).toBeCloseTo(1, 2)
    expect(west!.km).toBeCloseTo((2 * Math.hypot(500, 500)) / 1000, 2)
  })

  it('reaches a station on its own one-way lane from either end', () => {
    // the station's lane runs 1 -> 2 one-way; coming from 0, the car enters at 2
    const { net } = network(
      [
        [0, 0],
        [1000, 0],
        [500, 0],
      ],
      [
        [1, 2, { cls: 13, oneway: true }],
        [0, 2],
      ],
    )
    const [toStation] = measure(net, snap(net, place(0, 0))!, [snap(net, place(600, 0))])
    expect(toStation!.km).toBeCloseTo(0.6, 2)
  })

  it('goes straight along the road when start and station are on the same one', () => {
    const { net } = network(
      [
        [0, 0],
        [1000, 0],
      ],
      [[0, 1]],
    )
    const [ahead] = measure(net, snap(net, place(200, 5))!, [snap(net, place(700, 5))])
    expect(ahead!.km).toBeCloseTo(0.5, 2)
  })

  it('finds nothing to a station on a road cut off from the start', () => {
    const { net } = network(
      [
        [0, 0],
        [1000, 0],
        [0, 3000],
        [1000, 3000],
      ],
      [
        [0, 1],
        [2, 3],
      ],
    )
    expect(measure(net, snap(net, place(0, 0))!, [snap(net, place(500, 3000))])).toEqual([null])
  })
})

describe('putting a point on the road', () => {
  const junctions: [number, number][] = [
    [0, 0],
    [2000, 0],
    [0, 100],
    [2000, 100],
  ]

  it('takes the street rather than the motorway beside it, within 150 m', () => {
    const { net } = network(junctions, [
      [0, 1, { cls: 0 }],
      [2, 3],
    ])
    const at = snap(net, place(1000, 20))!
    expect(at.e).toBe(1)
    expect(at.offM).toBeCloseTo(80, 0)
  })

  it('takes the motorway when no street is near', () => {
    const { net } = network(junctions, [
      [0, 1, { cls: 0 }],
      [2, 3],
    ])
    expect(snap(net, place(1000, -200))!.e).toBe(0)
  })
})

describe('roads leaving the area covered', () => {
  //  0 ------- 1 ------- 2 ------- 3      a slow street along the border; 0 and 3 lead out of the area
  const junctions: [number, number][] = [
    [0, 0],
    [3000, 0],
    [6000, 0],
    [9000, 0],
  ]
  const roads: Road[] = [
    [0, 1, { kmh: 20 }],
    [1, 2, { kmh: 20 }],
    [2, 3, { kmh: 20 }],
  ]

  it('give no distance when a route out there could be faster', () => {
    const { net } = network(junctions, roads, [0, 3])
    // from next to 0 to next to 3: 9 km at 20 km/h inside; out there it might be quicker
    expect(measure(net, snap(net, place(100, 0))!, [snap(net, place(8900, 0))])).toEqual([null])
  })

  it('do not matter for a station closer than any way round', () => {
    const { net } = network(junctions, roads, [0, 3])
    const [near] = measure(net, snap(net, place(4000, 0))!, [snap(net, place(5000, 0))])
    expect(near!.km).toBeCloseTo(1, 2)
  })
})
