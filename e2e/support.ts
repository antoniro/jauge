// What every test starts from: a fixed moment, fixed prices, fixed history, and a map with no tiles to wait for.
import { existsSync, readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/** Thursday 26 November 2026, 16:30 in Quebec. */
export const NOW = new Date('2026-11-26T21:30:00Z')
const stations = readFileSync(new URL('./fixtures/stations.json', import.meta.url), 'utf8')
/** Every station gets the same short history: first seen on the 24th, two changes since. `{R}` is its current price. */
const history = (price: (fuel: string) => string) =>
  ['R', 'S', 'D'].map((f) => `2026-11-24T14:00:00Z,${f},${price(f)}\n`).join('') +
  '2026-11-25T15:10:00Z,R,144.9\n2026-11-26T12:40:00Z,R,141.9\n'

/**
 * The stations, with prices dating from `iso`. By default they are ten minutes old; older, the collector has stopped.
 * `change` gives some of them other prices first.
 */
export function stationsAsOf(iso: string, change: (stations: Saved[]) => void = () => {}) {
  const saved = JSON.parse(stations)
  change(saved.stations)
  return JSON.stringify({ ...saved, generatedAt: iso })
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
 * With `styleUntil`, the map style arrives only once it resolves, as on a slow phone: the cards show before the map has
 * loaded, for as long as the test needs.
 * `prices` gives some stations other prices than the fixed ones.
 * With `roads`, the site serves road tiles (the small ones in fixtures/roads, main roads around the test stations);
 * without, it has none and every distance is estimated. With `roadsUntil`, they arrive only once it resolves: when the
 * test says so, however slow the machine is, for a test that must see the estimates before the road distances come in.
 * Given a tile's name (`-295_181`), it says when that tile arrives: one hold per step, for road distances in two steps.
 * With `tour`, the tour shows as on a first visit; otherwise it counts as seen, out of the way of what is tested.
 * With `whatsNew`, the app decides by itself who is told what is new ("Nouveauté"); otherwise it counts as announced.
 */
export async function prepare(
  page: Page,
  {
    timers = false,
    pricesAsOf = '2026-11-26T21:20:00Z',
    credits = false,
    styleUntil = undefined as Promise<unknown> | undefined,
    prices = (_stations: Saved[]) => {},
    roads = false,
    roadsUntil = undefined as Promise<unknown> | ((tile: string) => Promise<unknown>) | undefined,
    tour = false,
    whatsNew = false,
  } = {},
) {
  if (!tour)
    await page.addInitScript(() => {
      if (!localStorage.getItem('jauge.tour'))
        localStorage.setItem('jauge.tour', JSON.stringify(['prices', 'reference', 'trip', 'fill', 'settings']))
    })
  if (!whatsNew)
    await page.addInitScript(() => {
      if (!localStorage.getItem('jauge.whatsNew')) localStorage.setItem('jauge.whatsNew', JSON.stringify(['trip']))
    })
  if (timers) await page.clock.install({ time: NOW })
  else await page.clock.setFixedTime(NOW)
  await page.route(`${DATA}stations.json`, (r) =>
    r.fulfill({ contentType: 'application/json', body: stationsAsOf(pricesAsOf, prices) }),
  )
  await page.route(`${DATA}meta.json`, (r) =>
    r.fulfill({ json: { generatedAt: '2026-11-26T20:25:00Z', since: '2026-11-24T14:00:00Z', stations: 344 } }),
  )
  await page.route(`${DATA}h/**`, (r) => r.fulfill({ contentType: 'text/plain', body: history(() => '139.9') }))
  // the road tiles, served by the site itself (docs/roads.md); asked from the app's worker, hence the context
  await page.context().route('**/roads/**', async (r) => {
    const path = new URL(r.request().url()).pathname
    const file = path.endsWith('/latest.json') ? 'index.json' : path.split('/').pop()!
    const at = new URL(`./fixtures/roads/${file}`, import.meta.url)
    if (!roads || !existsSync(at)) return r.fulfill({ status: 404 })
    if (roadsUntil && file.endsWith('.bin.gz'))
      await (typeof roadsUntil === 'function' ? roadsUntil(file.replace('.bin.gz', '')) : roadsUntil)
    await r.fulfill({
      body: readFileSync(at),
      contentType: file.endsWith('.json') ? 'application/json' : 'application/gzip',
    })
  })
  // the Régie itself is never asked: unless a test says otherwise, it cannot be reached
  await page.route('https://regieessencequebec.ca/**', (r) => r.abort())
  // an empty map style: the map is ready at once and draws nothing behind our own layers
  await page.route('https://tiles.openfreemap.org/**', async (r) => {
    if (!r.request().url().includes('/styles/')) return r.abort()
    await styleUntil
    await r.fulfill({ json: emptyStyle(credits) })
  })
}

/** Something a test holds back (prepare's `roadsUntil`, `styleUntil`) until it lets go, however slow the machine is. */
export function hold() {
  let letGo = () => {}
  const until = new Promise<void>((done) => (letGo = done))
  return { until, letGo }
}

/** Brossard as the place search gives it: its name, its middle, and the box around its stations. */
const brossard = {
  name: 'Brossard',
  lat: 45.45742,
  lon: -73.46451,
  bounds: bounds((JSON.parse(stations).stations as Saved[]).filter((s) => /, brossard$/i.test(s.a))),
}
export type Saved = {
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

/**
 * Waits until the map has loaded and stopped moving. The app shows its cards before the map has loaded, and puts the
 * camera on what it shows only once it has (unless the person moved the map first). Stopped means its signs,
 * bubbles and dots are there and have not moved for a few frames, each on whole pixels: MapLibre rounds where it
 * puts them only once the map stops, so one still between two pixels means the map has not finished moving.
 *
 * A test that taps something and then inspects the map (or saves a screenshot) waits for this first. Otherwise what
 * the map shows depends on whether it loaded before or after the tap: price tags or town bubbles at the same zoom
 * (`bandAt`), and a station tapped in a place keeps any closer zoom.
 */
export async function mapAtRest(page: Page) {
  const atRest = () =>
    page.locator('.station-map').evaluate(async (map) => {
      const places = () => [...map.querySelectorAll('.maplibregl-marker')].map((m) => m.style.transform)
      const before = places().join()
      for (let i = 0; i < 3; i++)
        await new Promise((done) => map.ownerDocument.defaultView!.requestAnimationFrame(done))
      const now = places()
      const whole = now.every((place) =>
        [...place.matchAll(/translate\((-?[\d.e]+)px, (-?[\d.e]+)px\)/g)].every(
          ([, x, y]) => Number.isInteger(Number(x)) && Number.isInteger(Number(y)),
        ),
      )
      return now.length > 0 && now.join() === before && whole
    })
  // the map may take a while to load on a slow machine
  await expect.poll(atRest, { message: 'the map is loaded and at rest', intervals: [50], timeout: 15_000 }).toBe(true)
}

/**
 * Drags the map with the mouse from `from` to `to`, as a person would: once it is at rest, from a bare patch of
 * map (moved a little up or down, the whole drag with it, when a sign or a bubble is there), and waits until it
 * is at rest again. With a position, checks the map did follow the mouse: the person's dot moved just as far.
 * `to` must be on the map: MapLibre ends a drag only when the mouse is let go over it.
 */
export async function dragMap(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  { restBefore = true, restAfter = true, steps = 3 } = {},
) {
  if (restBefore) await mapAtRest(page)
  const shift = await page
    .locator('.station-map')
    .evaluate(
      (map, { x, y }) =>
        [0, 16, -16, 32, -32, 48, -48, 64, -64].find((dy) =>
          map.ownerDocument.elementFromPoint(x, y + dy)?.classList.contains('maplibregl-canvas'),
        ),
      from,
    )
  expect(shift, `no bare patch of map around ${from.x}, ${from.y}`).toBeDefined()
  const dot = page.locator('.position-dot')
  const was = restAfter && (await dot.count()) ? await dot.boundingBox() : null
  await page.mouse.move(from.x, from.y + shift!)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y + shift!, { steps })
  await page.mouse.up()
  if (restAfter) await mapAtRest(page)
  if (!was) return
  const now = (await dot.boundingBox())!
  // the tests ask for reduced motion: the map does not coast on after the mouse lets go
  expect(Math.abs(now.x - was.x - (to.x - from.x))).toBeLessThanOrEqual(1)
  expect(Math.abs(now.y - was.y - (to.y - from.y))).toBeLessThanOrEqual(1)
}
