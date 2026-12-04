import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MeasureAnswer, MeasureAsk } from './messages.ts'
import saved from '../../../e2e/fixtures/stations.json?raw'
import index from '../../../e2e/fixtures/roads/index.json?raw'

// The worker in a stand-in browser: the site serves the small road tiles of the browser tests (e2e/fixtures/roads).
const site = import.meta.glob<string>('../../../e2e/fixtures/roads/*.bin.gz', {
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
async function answer(
  serve: (file: string, path: string) => boolean | number | 'offline',
  cache?: Partial<CacheStorage>,
  latest: () => string = () => index,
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
    const at = site[`../../../e2e/fixtures/roads/${file}`]
    return at ? download(at) : new Response(null, { status: 404 })
  })
  const reply = new Promise<MeasureAnswer>((done) => vi.stubGlobal('postMessage', done))
  await import('./worker.ts')
  ;(globalThis as unknown as { onmessage: (e: { data: MeasureAsk }) => void }).onmessage({ data: ask })
  return reply
}

describe('the road distance worker', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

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
