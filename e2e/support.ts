// What every test starts from: a fixed moment, fixed prices, fixed history, and a map with no tiles to wait for.
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

/** Thursday 26 November 2026, 16:30 in Quebec. */
const NOW = new Date('2026-11-26T21:30:00Z')
const stations = readFileSync(new URL('./fixtures/stations.json', import.meta.url), 'utf8')
/** Every station gets the same short history: first seen on the 24th, two changes since. `{R}` is its current price. */
const history = (price: (fuel: string) => string) =>
  ['R', 'S', 'D'].map((f) => `2026-11-24T14:00:00Z,${f},${price(f)}\n`).join('') +
  '2026-11-25T15:10:00Z,R,144.9\n2026-11-26T12:40:00Z,R,141.9\n'

/** The stations, with prices dating from `iso`. By default they are ten minutes old; older, the collector has stopped. */
export function stationsAsOf(iso: string) {
  return JSON.stringify({ ...JSON.parse(stations), generatedAt: iso })
}

/** The same stations, as if none of their prices had changed since `iso`. */
export function stationsUnchangedSince(iso: string) {
  const t = Date.parse(iso) / 1000
  const saved = JSON.parse(stations)
  for (const s of saved.stations) s.t = { R: t, S: t, D: t }
  return JSON.stringify(saved)
}

/** The Régie's own feed at `iso`: the same stations, with regular 20 cents cheaper than in ours. */
export function feedAsOf(iso: string) {
  const gasTypes = { R: 'Régulier', S: 'Super', D: 'Diesel' }
  const features = (JSON.parse(stations).stations as Saved[]).map((s) => ({
    geometry: { coordinates: [s.lon, s.lat] },
    properties: {
      Name: s.n,
      brand: s.b ?? 'Aucun',
      Address: s.a,
      Region: s.r,
      Prices: (['R', 'S', 'D'] as const).map((fuel) => {
        const price = s.p[fuel]
        if (price == null) return { GasType: gasTypes[fuel], Price: null, IsAvailable: false }
        const now = fuel === 'R' ? price - 20 : price
        return { GasType: gasTypes[fuel], Price: `${now.toFixed(1)}¢`, IsAvailable: true }
      }),
    },
  }))
  return JSON.stringify({ metadata: { generated_at: iso }, features })
}

export const FEED = 'https://regieessencequebec.ca/stations.geojson.gz'
export const DATA = 'https://raw.githubusercontent.com/antoniro/jauge/data/'

/** A map style that draws nothing; with `credits`, it names a source, so the map shows its button for the credits. */
const emptyStyle = (credits: boolean) => ({
  version: 8,
  sources: credits
    ? { land: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Carte de test' } }
    : {},
  layers: credits ? [{ id: 'land', type: 'circle', source: 'land' }] : [],
})

/**
 * With `timers`, the page's clock and timers can be moved forward by the test (page.clock.fastForward).
 * `pricesAsOf` is when our prices date from: ten minutes before the test's moment by default.
 * With `credits`, the map has credits to show, as the real one does.
 */
export async function prepare(
  page: Page,
  { timers = false, pricesAsOf = '2026-11-26T21:20:00Z', credits = false } = {},
) {
  if (timers) await page.clock.install({ time: NOW })
  else await page.clock.setFixedTime(NOW)
  await page.route(`${DATA}stations.json`, (r) =>
    r.fulfill({ contentType: 'application/json', body: stationsAsOf(pricesAsOf) }),
  )
  await page.route(`${DATA}meta.json`, (r) =>
    r.fulfill({ json: { generatedAt: '2026-11-26T20:25:00Z', since: '2026-11-24T14:00:00Z', stations: 344 } }),
  )
  await page.route(`${DATA}h/**`, (r) => r.fulfill({ contentType: 'text/plain', body: history(() => '139.9') }))
  // the Régie itself is never asked: unless a test says otherwise, it cannot be reached
  await page.route('https://regieessencequebec.ca/**', (r) => r.abort())
  // an empty map style: the map is ready at once and draws nothing behind our own layers
  await page.route('https://tiles.openfreemap.org/**', (r) =>
    r.request().url().includes('/styles/') ? r.fulfill({ json: emptyStyle(credits) }) : r.abort(),
  )
}

/** Brossard as the place search gives it: its name, its middle, and the box around its stations. */
const brossard = {
  name: 'Brossard',
  lat: 45.45742,
  lon: -73.46451,
  bounds: bounds((JSON.parse(stations).stations as Saved[]).filter((s) => /, brossard$/i.test(s.a))),
}
type Saved = {
  n: string
  b: string | null
  a: string
  r: string
  lat: number
  lon: number
  p: Partial<Record<'R' | 'S' | 'D', number>>
}
function bounds(group: Saved[]) {
  const lats = group.map((s) => s.lat)
  const lons = group.map((s) => s.lon)
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
}

/** Everything the tests know of: Montréal, Laval and the south shore, about 40 km across. */
const everywhere = {
  name: 'Montréal',
  lat: 45.5,
  lon: -73.55,
  bounds: bounds(JSON.parse(stations).stations as Saved[]),
}

/** Opens the app as someone looking at the whole of Montréal and its surroundings: too many stations to show every price. */
export async function openFromFurtherOut(page: Page, options: Parameters<typeof prepare>[1] = {}) {
  await prepare(page, options)
  await page.addInitScript((place) => {
    if (!localStorage.getItem('jauge.start'))
      localStorage.setItem('jauge.start', JSON.stringify({ at: 'place', place }))
  }, everywhere)
  await page.goto('/')
}

/** Opens the app as someone who already chose to look at Brossard. */
export async function openAtBrossard(page: Page, options: Parameters<typeof prepare>[1] = {}) {
  await prepare(page, options)
  await page.addInitScript((place) => {
    if (!localStorage.getItem('jauge.start'))
      localStorage.setItem('jauge.start', JSON.stringify({ at: 'place', place }))
  }, brossard)
  await page.goto('/')
}

/** Opens the app as someone standing in Brossard who lets the browser share their position. */
export async function openWithPosition(page: Page, options: Parameters<typeof prepare>[1] = {}) {
  await prepare(page, options)
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 45.4574, longitude: -73.4645 })
  await page.addInitScript(() => {
    if (!localStorage.getItem('jauge.start')) localStorage.setItem('jauge.start', JSON.stringify({ at: 'position' }))
  })
  await page.goto('/')
}
