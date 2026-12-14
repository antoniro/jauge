import { describe, expect, it } from 'vitest'
import type { RawTile } from './tile.ts'
import { HIGHWAY, ONEWAY, tileKey } from './tile.ts'
import { assemble, measure, measureFrom, routeTrip, snap } from './network.ts'

// Small hand-made networks in one tile, around 46.1, -71.9. Positions are given in metres east and north of a corner.
const LAT0 = 46.1
const LON0 = -71.9
const KX = 1.11195 * Math.cos((LAT0 * Math.PI) / 180)
const place = (east: number, north: number) => ({
  lat: LAT0 + north / 1.11195 / 1e5,
  lon: LON0 + east / KX / 1e5,
})

type Road = [
  from: number,
  to: number,
  /** `east`: its other end is junction `to` of the tile east, which is not loaded */
  opts?: { cls?: number; kmh?: number; oneway?: boolean; highway?: boolean; east?: boolean },
]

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
    toTile: Int8Array.from(roads, ([, , o = {}]) => (o.east ? 5 : -1)),
    to: Uint32Array.from(roads, ([, v]) => v),
    flags: Uint8Array.from(
      roads,
      ([, , o = {}]) => (o.cls ?? 11) | (o.oneway ? ONEWAY : 0) | (o.highway ? HIGHWAY : 0),
    ),
    rate: Uint8Array.from(roads, ([, , o = {}]) => o.kmh ?? 30),
    extra: new Uint32Array(roads.length),
  }
  return { net: assemble([tile]), at, key: tileKey(tile.x, tile.y) }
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

  it('keeps a Quebec trip and both legs of its stop even if an outside shortcut might exist', () => {
    const { net } = network(junctions, roads, [0, 3])
    const result = routeTrip(
      net,
      { base: '/', from: place(100, 0), end: place(8900, 0), stations: [{ id: 'stop', ...place(8000, 0) }] },
      null,
    )
    expect(result?.direct.km).toBeCloseTo(8.8, 2)
    expect(result?.stops[0].to.km).toBeCloseTo(7.9, 2)
    expect(result?.stops[0].onward.km).toBeCloseTo(0.9, 2)
  })

  it('do not matter for a station closer than any way round', () => {
    const { net } = network(junctions, roads, [0, 3])
    const [near] = measure(net, snap(net, place(4000, 0))!, [snap(net, place(5000, 0))])
    expect(near!.km).toBeCloseTo(1, 2)
  })
})

describe('starting and arriving at a junction', () => {
  //   0 ---> 1        a one-way east, 1 km
  //   |      |
  //   2 ---- 3        two-way streets round the block
  const block: [number, number][] = [
    [0, 0],
    [1000, 0],
    [0, -300],
    [1000, -300],
  ]
  const roads: Road[] = [
    [0, 1, { oneway: true }],
    [0, 2],
    [2, 3],
    [3, 1],
  ]

  it('can leave a junction by any road, even when put at the start of a one-way', () => {
    const { net } = network(block, roads)
    // standing at 0, put on the one-way at its very start: the street south is right there
    const [south] = measure(net, { e: 0, t: 0, offM: 0 }, [{ e: 1, t: 0.5, offM: 0 }])
    expect(south!.km).toBeCloseTo(0.15, 2)
  })

  it('can reach a station at the far end of a one-way from the other roads there', () => {
    const { net } = network(block, roads)
    // from the middle of 3-1, to a station at 1, put on the one-way 0 -> 1 at its end
    const [there] = measure(net, { e: 3, t: 0.5, offM: 0 }, [{ e: 0, t: 1, offM: 0 }])
    expect(there!.km).toBeCloseTo(0.15, 2)
  })
})

describe('the stations, as the app measures them', () => {
  it('a station is 0 km from itself when it is the starting point, on a one-way too', () => {
    //   0 ---> 1    a one-way east, and back round the block
    //   |      |
    //   2 ---- 3
    const { net, key } = network(
      [
        [0, 0],
        [1000, 0],
        [0, -300],
        [1000, -300],
      ],
      [
        [0, 1, { oneway: true }],
        [0, 2],
        [2, 3],
        [3, 1],
      ],
    )
    // matched when the tiles were built at 0.4 along the one-way (rounded), and really a little farther
    const station = { id: 's', ...place(400.4, 0) }
    const [itself] = measureFrom(net, station, [station], { s: [key, 0, 0.4, station.lat, station.lon] })!
    expect(itself!.km).toBe(0)
  })

  it('a station matched to a road that leaves the tiles loaded is put on the nearest road there is', () => {
    //   1
    //   |      the station is matched to 0 -> (the tile east, not loaded)
    //   0 ---------->
    const { net, key } = network(
      [
        [0, 0],
        [0, 1000],
      ],
      [
        [0, 1],
        [0, 0, { east: true }],
      ],
    )
    const station = { id: 's', ...place(300, 500) }
    const [there] = measureFrom(net, place(0, 1000), [station], { s: [key, 1, 0.3, station.lat, station.lon] })!
    expect(there!.km).toBeCloseTo(0.5, 2)
  })
})

describe('a trip with one stop', () => {
  it('takes the long way out of a one-way lane and skips a dead end with no exit', () => {
    const { net, at } = network(
      [
        [0, 0],
        [1000, 0],
        [1000, 1000],
        [0, 1000],
        [2000, 0],
      ],
      [
        [0, 1, { oneway: true }],
        [1, 2, { oneway: true }],
        [2, 3, { oneway: true, highway: true, kmh: 60 }],
        [3, 0, { oneway: true }],
        [1, 4, { oneway: true }],
      ],
    )
    const result = routeTrip(
      net,
      {
        base: '/',
        from: place(250, 0),
        end: place(1000, 500),
        stations: [
          { id: 'ahead', ...place(750, 0) },
          { id: 'behind', ...place(1000, 750) },
          { id: 'dead', ...at[4] },
        ],
      },
      null,
    )!
    expect(result.direct.km).toBeCloseTo(1.25, 2)
    expect(result.direct.minutes).toBeCloseTo(2.5, 2)
    expect(result.path).toHaveLength(3)
    expect(result.path[1][0]).toBeCloseTo(at[1].lon, 4)
    expect(result.stops.map((s) => s.id)).toEqual(['ahead', 'behind'])
    expect(result.stops[0].to.km).toBeCloseTo(0.5, 2)
    expect(result.stops[0].onward.km).toBeCloseTo(0.75, 2)
    expect(result.stops[1].onward.km).toBeCloseTo(3.75, 2)
    expect(result.stops[1].onward.highwayKm).toBeCloseTo(1, 2)
    expect(result.stops[1].onward.minutes).toBeCloseTo(6.5, 2)
    // Each stop's path starts at `from`, goes through the station, and follows the one-way loop to `end`.
    const behindPath = result.stops[1].path!
    expect(behindPath[0]).toEqual([place(250, 0).lon, place(250, 0).lat])
    expect(behindPath.at(-1)).toEqual([place(1000, 500).lon, place(1000, 500).lat])
    expect(behindPath).toContainEqual([place(1000, 750).lon, place(1000, 750).lat])
    expect(behindPath.some(([lon, lat]) => Math.abs(lon - at[3].lon) < 1e-4 && Math.abs(lat - at[3].lat) < 1e-4)).toBe(
      true,
    )
  })

  it('declines an unreachable destination', () => {
    const { net } = network(
      [
        [0, 0],
        [1000, 0],
      ],
      [[0, 1, { oneway: true }]],
    )
    expect(routeTrip(net, { base: '/', from: place(800, 0), end: place(200, 0), stations: [] }, null)).toBeNull()
  })
})
