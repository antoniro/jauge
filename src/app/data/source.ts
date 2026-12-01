// Where the app gets its data: the files our collector saves on the `data` branch (formats: docs/data.md).
// The website is static and cannot be republished every few minutes, so they are read straight from GitHub,
// which serves them to any site and keeps them for five minutes.
import type { Change } from '../domain/history'
import { monthsBetween, parseHistory } from '../domain/history'
import type { Fuel, Station } from '../domain/station'

const DATA = 'https://raw.githubusercontent.com/antoniro/jauge/data'

/** A station as the collector saves it: short keys, because the file holds some 2,500 of them. */
interface SavedStation {
  id: string
  n: string
  b: string | null
  a: string
  r: string
  lat: number
  lon: number
  p: Partial<Record<Fuel, number>>
  /** per fuel, when its price last changed, in seconds */
  t?: Partial<Record<Fuel, number>>
}
interface SavedStations {
  generatedAt: string
  stations: SavedStation[]
}

export interface Stations {
  /** when the Régie generated these prices */
  generatedAt: string
  stations: Station[]
}

const toStation = (s: SavedStation): Station => ({
  id: s.id,
  name: s.n,
  brand: s.b,
  address: s.a,
  region: s.r,
  lat: s.lat,
  lon: s.lon,
  prices: s.p,
  changedAt: Object.fromEntries(Object.entries(s.t ?? {}).map(([fuel, seconds]) => [fuel, seconds * 1000])),
})

async function get(path: string): Promise<Response | null> {
  try {
    const res = await fetch(`${DATA}/${path}`)
    return res.ok ? res : null
  } catch {
    return null
  }
}

/** Current prices. When GitHub cannot be reached, the snapshot shipped with the site, so the app still opens. */
export async function loadStations(): Promise<Stations> {
  const res = (await get('stations.json')) ?? (await fetch(`${import.meta.env.BASE_URL}data/stations.json`))
  const saved: SavedStations = await res.json()
  return { generatedAt: saved.generatedAt, stations: saved.stations.map(toStation) }
}

interface Meta {
  /** since when prices have been collected */
  since: string
}
let meta: Promise<Meta | null> | undefined
function loadMeta(): Promise<Meta | null> {
  meta ??= get('meta.json').then((res) => (res ? res.json() : null))
  return meta
}

/**
 * One station's price changes for one fuel over a period, oldest first.
 * A price that did not change during the period has no line in those months' files: then the station itself
 * says since when it has been charging its current price.
 */
export async function loadHistory(station: Station, fuel: Fuel, from: number, to: number): Promise<Change[]> {
  // nothing was collected before `since`, so older months are not asked for
  const since = Date.parse((await loadMeta())?.since ?? '')
  const months = monthsBetween(Number.isNaN(since) ? from : Math.max(from, since), to)
  const files = await Promise.all(months.map((month) => get(`h/${month}/${station.id}.csv`)))
  const texts = await Promise.all(files.map((file) => (file ? file.text() : '')))
  const changes = texts.flatMap((text) => parseHistory(text, fuel))
  const price = station.prices[fuel]
  const changedAt = station.changedAt[fuel]
  if (!changes.length && price != null && changedAt != null) return [{ at: changedAt, price: price }]
  return changes
}
