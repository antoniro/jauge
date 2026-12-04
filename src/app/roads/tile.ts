// The road tiles: Quebec's drivable roads cut into squares of a quarter of a degree, as the app downloads them.
// Written by scripts/roads/build.mjs from OpenStreetMap (ODbL), read here and in that script. Format: docs/roads.md.
//
// Self-contained on purpose: the build script loads this file with Node, which cannot resolve the app's imports.

/** Which version of the format below a tile is in: a tile in another one is not read. */
export const FORMAT = 1
/** A tile's side, in degrees of latitude and longitude. */
export const TILE_DEG = 0.25
/** Positions are in 1e-5 degrees (about a metre). */
export const UNITS = 1e5
const TILE = TILE_DEG * UNITS

/** An edge's flags byte: its road type (scripts/roads/profile.mjs, CLASSES) in the low 4 bits, then: */
export const CLASS_MASK = 15
/** it can only be driven from its first end to its second */
export const ONEWAY = 16
/** it counts as highway driving for fuel */
export const HIGHWAY = 32
/** Road types under this (motorways, expressways and their ramps) are not where a person or a station is placed. */
export const FIRST_STREET_CLASS = 4

export const tileOf = (lat: number, lon: number): [number, number] => [
  Math.floor((lon * UNITS) / TILE),
  Math.floor((lat * UNITS) / TILE),
]
export const tileKey = (x: number, y: number) => `${x}_${y}`

/**
 * Metres between two positions in 1e-5 degrees, on a flat map around them: an edge's straight chord. The tiles only
 * store how much longer than this an edge is, so both sides must compute it the same way.
 */
export function chordM(lat1: number, lon1: number, lat2: number, lon2: number) {
  const kx = 1.11195 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / (180 * UNITS))
  return Math.hypot((lon2 - lon1) * kx, (lat2 - lat1) * 1.11195)
}

/** One tile, as stored: its junctions and the edges that start from them. */
export interface RawTile {
  x: number
  y: number
  /** junction positions, 1e-5 degrees */
  lat: Int32Array
  lon: Int32Array
  /** junctions where a road leaves the area the roads cover (Quebec): a route might be shorter out there */
  border: Uint32Array
  /** per edge: the junction it starts from, in this tile */
  from: Uint32Array
  /** per edge: the tile its other end is in: -1 this one, else 0..8 for (dy + 1) * 3 + (dx + 1) */
  toTile: Int8Array
  /** per edge: its other end, in that tile */
  to: Uint32Array
  flags: Uint8Array
  /** per edge: the speed the route is chosen by, km/h */
  rate: Uint8Array
  /** per edge: metres longer than its straight chord */
  extra: Uint32Array
}

/** Reads the neighbour code back: [dx, dy] from this tile. */
export const neighbour = (code: number): [number, number] => [(code % 3) - 1, Math.floor(code / 3) - 1]

/** A tile's bytes (already unzipped) → its junctions and edges. Throws on a tile of another format. */
export function decodeTile(bytes: Uint8Array, x: number, y: number): RawTile {
  let p = 0
  const varint = () => {
    let n = 0
    let scale = 1
    let b: number
    do {
      b = bytes[p++]
      n += (b & 127) * scale
      scale *= 128
    } while (b & 128)
    return n
  }
  const zigzag = () => {
    const n = varint()
    return n % 2 ? -(n + 1) / 2 : n / 2
  }
  const format = varint()
  if (format !== FORMAT) throw new Error(`road tile ${x}_${y}: format ${format}`)
  const nV = varint()
  const nE = varint()
  const nB = varint()

  const lat = new Int32Array(nV)
  const lon = new Int32Array(nV)
  let la = y * TILE
  let lo = x * TILE
  for (let i = 0; i < nV; i++) {
    la += zigzag()
    lo += zigzag()
    lat[i] = la
    lon[i] = lo
  }
  const from = new Uint32Array(nE)
  for (let i = 0, e = 0; i < nV; i++) for (let d = varint(); d > 0; d--) from[e++] = i
  const flags = bytes.slice(p, p + nE)
  p += nE
  const rate = bytes.slice(p, p + nE)
  p += nE
  const toTile = new Int8Array(nE)
  const to = new Uint32Array(nE)
  for (let e = 0; e < nE; e++) {
    const code = varint()
    if (code % 2 === 0) {
      const half = code / 2
      to[e] = from[e] + (half % 2 ? -(half + 1) / 2 : half / 2)
      toTile[e] = -1
    } else {
      toTile[e] = (code - 1) / 2
      to[e] = varint()
    }
  }
  const extra = new Uint32Array(nE)
  for (let e = 0; e < nE; e++) extra[e] = varint()
  const border = new Uint32Array(nB)
  for (let i = 0, at = 0; i < nB; i++) border[i] = at += varint()
  return { x, y, lat, lon, border, from, toTile, to, flags, rate, extra }
}
