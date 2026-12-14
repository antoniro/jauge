import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MeasureAnswer, MeasureAsk, TripAsk, TripAnswer } from './messages.ts'
import { tripStops } from '../domain/tripStops'
import { station } from '../testing/stations'
import gatineau from '../../../e2e/fixtures/gatineau/index.json?raw'
import saved from '../../../e2e/fixtures/stations.json?raw'
import index from '../../../e2e/fixtures/roads/index.json?raw'

// The worker in a stand-in browser: the site serves the small road tiles of the browser tests (e2e/fixtures/roads).
const site = import.meta.glob<string>('../../../e2e/fixtures/{roads,gatineau}/*.bin.gz', {
  query: '?inline',
  import: 'default',
  eager: true,
})
const stations = (JSON.parse(saved).stations as MeasureAsk['stations'])
  .filter((s) => Math.abs(s.lat - 45.4574) < 0.05 && Math.abs(s.lon + 73.4645) < 0.07)
  .map(({ id, lat, lon }) => ({ id, lat, lon }))
const download = globalThis.fetch
const ask: MeasureAsk = { id: 1, base: '/', from: { lat: 45.4574, lon: -73.4645 }, radiusKm: 10, stations }

/**
 * Asks the worker, the site serving the files `serve` says yes to (by name, and by path), and for the others the
 * status it gives (404 when it says no), or no answer at all ('offline'); the browser's cache is
 * `cache`, or none. `latest` is the index the site gives each time it is asked (the fixtures' own by default).
 */
function serveTiles(
  serve: (file: string, path: string) => boolean | number | 'offline',
  cache?: Partial<CacheStorage>,
  latest: () => string = () => index,
  folder = 'roads',
) {
  vi.stubGlobal('self', globalThis)
  vi.stubGlobal('location', { origin: 'http://site' })
  if (cache) vi.stubGlobal('caches', cache)
  vi.stubGlobal('fetch', async (url: URL | string) => {
    const path = new URL(url).pathname
    const file = path.endsWith('/latest.json') ? 'index.json' : path.split('/').pop()!
    const served = serve(file, path)
    if (served === 'offline') throw new TypeError('Failed to fetch')
    if (served !== true) return new Response(null, { status: served || 404 })
    if (file === 'index.json') return new Response(latest())
    const at = site[`../../../e2e/fixtures/${folder}/${file}`]
    return at ? download(at) : new Response(null, { status: 404 })
  })
}

async function answer(...args: Parameters<typeof serveTiles>) {
  serveTiles(...args)
  const reply = new Promise<MeasureAnswer>((done) => vi.stubGlobal('postMessage', done))
  await import('./worker.ts')
  ;(globalThis as unknown as { onmessage: (e: { data: MeasureAsk }) => void }).onmessage({ data: ask })
  return reply
}

async function askTrip(trip: TripAsk) {
  const reply = new Promise<TripAnswer>((done) => vi.stubGlobal('postMessage', done))
  await import('./worker.ts')
  ;(globalThis as unknown as { onmessage: (e: { data: TripAsk }) => void }).onmessage({ data: trip })
  const result = await reply
  if (!result || typeof result === 'string') throw new Error('No trip')
  return result
}

describe('the road distance worker', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

  it('measures Gatineau to Montréal through Quebec and prices the detour via Lachute', async () => {
    serveTiles(
      () => true,
      undefined,
      () => gatineau,
      'gatineau',
    )
    const pumps = [
      station('Lachute', 0, 147, { lat: 45.6397, lon: -74.32736 }),
      station('Brownsburg-Chatham', 0, 150, { lat: 45.63139, lon: -74.39333 }),
    ]
    const result = await askTrip({
      base: '/',
      from: { lat: 45.4765, lon: -75.7013 },
      end: { lat: 45.5088, lon: -73.5541 },
      stations: pumps,
    })
    // Recorded on the full December 2026 road tiles before reducing the fixture.
    expect(result.direct.km).toBeCloseTo(203.327, 3)
    expect(result.direct.highwayKm).toBeCloseTo(185.365, 3)
    expect(result.direct.minutes).toBeCloseTo(160.249, 3)
    const stop = result.stops.find((s) => s.id === 'Lachute')!
    expect(stop.to.km).toBeCloseTo(124.018, 3)
    expect(stop.onward.km).toBeCloseTo(81.881, 3)
    const comparison = tripStops(
      result,
      pumps,
      {
        fuel: 'R',
        fillLitres: 50,
        consumption: 8,
        consumptionMode: 'split',
        consumptionSplit: { city: 10, highway: 6 },
        radiusKm: null,
        detourCounted: 'roundTrip',
      },
      5,
      130,
    )!
    expect(comparison.reference.station.id).toBe('Brownsburg-Chatham')
    const best = comparison.list[0]
    // Full tiles, both legs together: 20.867 city + 185.033 highway vs 19.625 + 185.538 km.
    const extraLitres = (1.242 * 10 - 0.505 * 6) / 100
    const fuelCost = Math.round(extraLitres * 150)
    expect(best.burned - comparison.reference.burned).toBeCloseTo(extraLitres, 4)
    expect(best).toMatchObject({
      station: { id: 'Lachute' },
      priceCents: 150,
      detourCents: fuelCost,
      realCents: 3 * 50 - fuelCost,
    })
    expect(best.minutes).toBeCloseTo(4.228, 3)
    expect(best.extraKm).toBeCloseTo(2.573, 3)
  })

  it('returns the direct route and measured legs on both sides of a real stop', async () => {
    serveTiles(() => true)
    const result = await askTrip({ base: ask.base, from: ask.from, end: stations[0], stations })
    expect(result.path.length).toBeGreaterThan(2)
    expect(result.direct.minutes).toBeGreaterThan(0)
    expect(result.stops.length).toBeGreaterThan(1)
    const atEnd = result.stops.find((s) => s.id === stations[0].id)!
    expect(atEnd.to).toEqual(result.direct)
    expect(atEnd.onward.km).toBe(0)
  })

  it('measures with the tiles even when the browser refuses its cache (a private window)', async () => {
    const refused = () => Promise.reject(new DOMException('no cache here', 'SecurityError'))
    const reply = await answer(() => true, { open: refused, keys: refused })
    expect(reply.distances?.length).toBeGreaterThan(stations.length / 2)
    expect(reply.retry).toBe(false)
  })

  it('measures with the tiles even when the browser refuses its cache at once (no promise to catch)', async () => {
    const refused = () => {
      throw new DOMException('no cache here', 'SecurityError')
    }
    const reply = await answer(() => true, { open: refused, keys: refused })
    expect(reply.distances?.length).toBeGreaterThan(stations.length / 2)
    expect(reply.retry).toBe(false)
  })

  it('takes the new tiles when a newer build replaced the ones it knew (a page left open across a release)', async () => {
    // the site served an older build when the worker started; its tiles are gone since
    const older = JSON.stringify({ ...JSON.parse(index), version: 'older' })
    let asked = 0
    const reply = await answer(
      (_, path) => !path.includes('/older/'),
      undefined,
      () => (asked++ ? index : older),
    )
    expect(reply.distances?.length).toBeGreaterThan(stations.length / 2)
    expect(reply.retry).toBe(false)
  })

  it('gives no road distance while a tile of the area cannot be had, and says to ask again', async () => {
    const reply = await answer((file) => file !== '-295_181.bin.gz')
    expect(reply.distances).toEqual([])
    expect(reply.retry).toBe(true)
  })

  it('when the site cannot be reached or fails for a while, says to ask again without calling it the end', async () => {
    for (const failing of ['offline', 503] as const) {
      vi.resetModules()
      const reply = await answer((file) => (file === 'index.json' ? failing : true))
      expect(reply).toMatchObject({ distances: [], retry: true })
    }
  })

  it('without road tiles on the site, says there are none for now, and to ask again', async () => {
    const reply = await answer((file) => file !== 'index.json')
    expect(reply).toMatchObject({ distances: null, retry: true })
  })
})
