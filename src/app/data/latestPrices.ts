// Which prices the app shows: the ones we collected, or the Régie's own feed when ours are late or missing.
import { diff, looksBroken, stamp } from '../../../scripts/collect/lib.mjs'
import type { Station } from '../domain/station'
import type { SavedStations } from './source'
import { loadFeed, loadSavedStations, toStation } from './source'

/** The collector saves prices at least every half hour. Older than this, they are out of date. */
export const OUT_OF_DATE_AFTER_MS = 60 * 60 * 1000
/** Coming back to the app asks for prices again: the Régie is not asked each time. Just under the app's own rhythm. */
const FEED_AT_MOST_EVERY_MS = 4 * 60 * 1000

export interface LatestPrices {
  stations: Station[]
  /** When the prices date from (milliseconds) */
  pricesAt: number
  /** When the prices date from, if they are out of date. Null when they are fresh. */
  outOfDateSince: number | null
}

const isOutOfDate = (prices: SavedStations) => Date.now() - Date.parse(prices.generatedAt) > OUT_OF_DATE_AFTER_MS

/**
 * The same prices, an instant later: they turn out of date an hour after they date from, whether or not an answer
 * has come in since. Returns the prices themselves while nothing changes.
 */
export function aged(latest: LatestPrices, now = Date.now()): LatestPrices {
  const outOfDateSince = now - latest.pricesAt > OUT_OF_DATE_AFTER_MS ? latest.pricesAt : null
  return outOfDateSince === latest.outOfDateSince ? latest : { ...latest, outOfDateSince }
}

/**
 * Calls `then` once the prices turn out of date (as `aged` says it), and gives a function that cancels it. A timer
 * can fire a hair before the clock says the hour is up: it then waits for the rest.
 */
export function whenOutOfDate(latest: LatestPrices, then: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const wait = () => {
    const left = latest.pricesAt + OUT_OF_DATE_AFTER_MS - Date.now()
    if (left < 0) then()
    else timer = setTimeout(wait, left + 1)
  }
  wait()
  return () => clearTimeout(timer)
}

/** Gives a function that answers with the latest prices each time it is called, or null while there are none at all. */
export function followPrices(readSaved = loadSavedStations, readFeed = loadFeed): () => Promise<LatestPrices | null> {
  let held: SavedStations | null = null
  let stations: Station[] = []
  let feedAskedAt = -Infinity

  /** An older answer (the copy shipped with the site, for example) never replaces what we have. */
  function keep(prices: SavedStations) {
    if (held && prices.generatedAt <= held.generatedAt) return
    held = prices
    stations = prices.stations.map(toStation)
  }

  async function askFeed() {
    const feed = await readFeed()
    if (!feed.generatedAt || looksBroken(held?.stations.length ?? 0, feed.stations.length)) return
    const generatedAt = stamp(feed.generatedAt)
    // the feed does not say when a price changed: like the collector, we date a change from when we notice it
    keep({ generatedAt, stations: diff(held?.stations, feed.stations, generatedAt).stations })
  }

  return async () => {
    const saved = await readSaved().catch(() => null)
    if (saved) keep(saved)
    if ((!saved || isOutOfDate(saved)) && Date.now() - feedAskedAt >= FEED_AT_MOST_EVERY_MS) {
      feedAskedAt = Date.now()
      await askFeed().catch(() => {}) // then what we have stays
    }
    if (!held) return null
    const pricesAt = Date.parse(held.generatedAt)
    return { stations, pricesAt, outOfDateSince: isOutOfDate(held) ? pricesAt : null }
  }
}
