// Pure logic of the price collector: no network, no files. See docs/data.md for the file formats.
// The app runs it too, when it has to read the Régie's feed itself: nothing here may need Node.

export const FEED = 'https://regieessencequebec.ca/stations.geojson.gz'

const FUEL_KEY = { Régulier: 'R', Super: 'S', Diesel: 'D' }
export const FUELS = ['R', 'S', 'D']

/** Quebec, generously. A station outside this box has no usable position (the feed has at least one at 0, 0). */
const inQuebec = (lat, lon) => lat > 44 && lat < 63 && lon > -80 && lon < -56

/** The feed has no station identifier, so we make one from what identifies a station: its address and position. */
export async function stationId(address, lat, lon) {
  const text = new TextEncoder().encode(`${address}|${lat.toFixed(5)}|${lon.toFixed(5)}`)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', text))
  return btoa(String.fromCharCode(...hash))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .slice(0, 10)
}

/** "166.4¢" → 166.4 */
export const parsePrice = (text) => {
  const n = Number(
    String(text ?? '')
      .replace('¢', '')
      .replace(',', '.')
      .trim(),
  )
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Turns the Régie's feed into our compact station list. Stations we cannot place are set aside, not guessed. */
export async function toStations(feed) {
  const stations = [],
    skipped = []
  for (const feature of feed.features ?? []) {
    const listed = feature.properties ?? {}
    const [lon, lat] = feature.geometry?.coordinates ?? []
    if (typeof lat !== 'number' || typeof lon !== 'number' || !inQuebec(lat, lon)) {
      skipped.push({ name: listed.Name ?? null, address: listed.Address ?? null, reason: 'no usable position' })
      continue
    }
    const prices = {}
    for (const posted of listed.Prices ?? []) {
      const fuel = FUEL_KEY[posted.GasType]
      const price = posted.IsAvailable ? parsePrice(posted.Price) : null
      if (fuel && price != null) prices[fuel] = price
    }
    // short keys: the file holds some 2,500 stations (docs/data.md)
    stations.push({
      id: await stationId(listed.Address, lat, lon),
      n: listed.Name,
      b: !listed.brand || listed.brand === 'Aucun' ? null : listed.brand,
      a: listed.Address,
      r: listed.Region,
      lat: +lat.toFixed(5),
      lon: +lon.toFixed(5),
      p: prices,
    })
  }
  return { generatedAt: feed.metadata?.generated_at ?? null, stations, skipped }
}

/** "2026-11-26T20:20:00.4124592Z" → "2026-11-26T20:20:00Z" */
export const stamp = (iso) => new Date(iso).toISOString().replace(/\.\d+Z$/, 'Z')

/**
 * Compares the stations seen now with those of the previous run.
 * Returns the price changes to append to the history (each with the price it replaces and since when that one held),
 * and the stations carrying, per fuel, when its price last changed (`t`, unix seconds).
 * - a station or fuel seen for the first time gets a line too, so every history starts with a known price;
 * - a fuel that is no longer sold gets a line with an empty price;
 * - a station that left the feed gets nothing: we cannot know why.
 */
export function diff(previous, stations, at) {
  const before = new Map((previous ?? []).map((s) => [s.id, s]))
  const seconds = Math.floor(new Date(at).getTime() / 1000)
  const changes = []
  const next = stations.map((s) => {
    const old = before.get(s.id)
    const t = {}
    for (const fuel of FUELS) {
      const now = s.p[fuel] ?? null,
        was = old?.p?.[fuel] ?? null
      if (now === was) {
        if (now != null && old?.t?.[fuel] != null) t[fuel] = old.t[fuel]
        continue
      }
      const held = was != null && old.t?.[fuel] != null ? { price: was, since: old.t[fuel] } : null
      changes.push({ id: s.id, fuel, price: now, held })
      if (now != null) t[fuel] = seconds
    }
    return { ...s, t }
  })
  return { changes, stations: next }
}

/** One file per station per month, so the app only ever downloads a few small files for a chart. */
export const historyFile = (id, at) => `h/${stamp(at).slice(0, 7)}/${id}.csv`
export const historyLine = (at, fuel, price) => `${stamp(at)},${fuel},${price ?? ''}\n`

/**
 * What to add to a station's file of the month for one price change, given what the file already holds.
 * When it is the fuel's first line of the month, the price that held until now goes first, with its own earlier
 * date: each month's file then says on its own which price was in force before its first change.
 */
export function historyLines(fileSoFar, change, at) {
  const fuelIsThere = fileSoFar.split('\n').some((line) => line.split(',')[1] === change.fuel)
  const carried =
    change.held && !fuelIsThere ? historyLine(new Date(change.held.since * 1000), change.fuel, change.held.price) : ''
  return carried + historyLine(at, change.fuel, change.price)
}

/** A feed that suddenly lost most of its stations is broken, not news. */
export const looksBroken = (previousCount, count) => count === 0 || (previousCount > 0 && count < previousCount * 0.5)
