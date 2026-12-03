// Where the app gets its data: the files our collector saves on the `data` branch (formats: docs/data.md).
// The website is static and cannot be republished every few minutes, so they are read straight from GitHub,
// which serves them to any site and keeps them for five minutes.
// When those files are late, the Régie's own feed is read instead (latestPrices.ts).
import type { SavedStation } from '../../../scripts/collect/lib.mjs'
import { FEED, toStations } from '../../../scripts/collect/lib.mjs'
import type { Change } from '../domain/history'
import { monthsBetween, parseHistory } from '../domain/history'
import type { Fuel, Station } from '../domain/station'

const DATA = 'https://raw.githubusercontent.com/antoniro/jauge/data'

/**
 * How long the Régie may take to send its feed. Until then there may be nothing on screen, and our own prices can
 * be shown.
 */
const FEED_TIMEOUT_MS = 8000
/**
 * How long GitHub may take to send one of our own files, and the site the copy shipped with it. A request that
 * stalls would otherwise hold the screen on old prices and keep the next source, the backup, from being asked.
 */
export const SAVED_TIMEOUT_MS = 8000

/** The prices as the collector saves them. */
export interface SavedStations {
  /** when the Régie generated these prices */
  generatedAt: string
  stations: SavedStation[]
}

export const toStation = (s: SavedStation): Station => ({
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

/**
 * Asks for a file and reads it whole, within `timeoutMs` for both: an answer whose content stalls after it began
 * is given up too. Null when it fails, answers an error, or takes too long.
 */
async function read<T>(url: string, content: (res: Response) => Promise<T>, timeoutMs: number): Promise<T | null> {
  const signal = AbortSignal.timeout(timeoutMs)
  const late = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  const answer = async () => {
    const res = await fetch(url, { signal })
    if (!res.ok) throw new Error(`${url} answered ${res.status}`)
    return content(res)
  }
  try {
    return await Promise.race([answer(), late])
  } catch {
    return null
  }
}
const json = (res: Response) => res.json()
const get = (path: string) => read(`${DATA}/${path}`, json, SAVED_TIMEOUT_MS)

/**
 * The prices we collected. When GitHub cannot be reached, answers an error or is too slow, the copy shipped with
 * the site; when that fails too, an error, so the Régie's feed is asked.
 */
export async function loadSavedStations(timeoutMs = SAVED_TIMEOUT_MS): Promise<SavedStations> {
  const prices =
    (await read<SavedStations>(`${DATA}/stations.json`, json, timeoutMs)) ??
    (await read<SavedStations>(`${import.meta.env.BASE_URL}data/stations.json`, json, timeoutMs))
  if (!prices) throw new Error('neither our prices nor the copy shipped with the site could be read')
  return prices
}

/** The prices straight from the Régie, read the way the collector reads them. */
export async function loadFeed(timeoutMs = FEED_TIMEOUT_MS) {
  const feed = await read(FEED, json, timeoutMs)
  if (!feed) throw new Error('the feed could not be read')
  return toStations(feed)
}

interface Meta {
  /** since when prices have been collected */
  since: string
}
let meta: Promise<Meta | null> | undefined
function loadMeta(): Promise<Meta | null> {
  meta ??= get('meta.json')
  return meta
}

/** The text of one station's history file for a month ("2026-11"); empty when it has none. */
export type ReadMonth = (stationId: string, month: string) => Promise<string>
const readSavedMonth: ReadMonth = async (stationId, month) =>
  (await read(`${DATA}/h/${month}/${stationId}.csv`, (res) => res.text(), SAVED_TIMEOUT_MS)) ?? ''
/** Nothing was collected before this moment, so older months are not asked for. */
const collectedSince = async () => Date.parse((await loadMeta())?.since ?? '') || 0

/**
 * One station's price changes for one fuel over a period, oldest first, including the last change before the
 * period when the files have it (each month's file repeats the price that held when the month began).
 * A price that did not change at all lately has no line in those files: then the station itself says since when
 * it has been charging the price it posts. Likewise when its price is newer than those files.
 */
export async function loadHistory(
  station: Station,
  fuel: Fuel,
  from: number,
  to: number,
  read: ReadMonth = readSavedMonth,
  since: Promise<number> = collectedSince(),
): Promise<Change[]> {
  const months = monthsBetween(Math.max(from, await since), to)
  const texts = await Promise.all(months.map((month) => read(station.id, month)))
  const changes = texts
    .flatMap((text) => parseHistory(text, fuel))
    // a line repeated at the top of the next month's file
    .filter((change, i, all) => change.at !== all[i - 1]?.at)
  const price = station.prices[fuel]
  const changedAt = station.changedAt[fuel]
  if (price == null || changedAt == null) return changes
  const last = changes.at(-1)
  return !last || (last.price !== price && last.at < changedAt) ? [...changes, { at: changedAt, price }] : changes
}
