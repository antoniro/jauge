import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavedStation } from '../../../scripts/collect/lib.mjs'
import { toStations } from '../../../scripts/collect/lib.mjs'
import { OUT_OF_DATE_AFTER_MS, aged, followPrices, whenOutOfDate } from './latestPrices'
import { toStation } from './source'

const NOW = Date.parse('2026-12-02T15:00:00Z')
const MINUTE = 60_000
const ago = (minutes: number) => new Date(Date.now() - minutes * MINUTE).toISOString().replace('.000Z', 'Z')
const seconds = (iso: string) => Date.parse(iso) / 1000
const CHANGED = '2026-11-28T12:00:00Z'

const saved: SavedStation = {
  id: '0cxWKFxbDq',
  n: '2642-4101 Québec Inc.',
  b: 'Shell',
  a: '230 av. Murdoch, Rouyn-Noranda',
  r: 'Abitibi-Témiscamingue',
  lat: 48.24676,
  lon: -79.01957,
  p: { R: 166.4, S: 204.4 },
  t: { R: seconds(CHANGED), S: seconds(CHANGED) },
}
const ours = (minutesOld: number) => ({ generatedAt: ago(minutesOld), stations: [saved] })
/** The same station as the Régie writes it, and the entry the Régie keeps for itself. */
const feed = (regular: string, minutesOld = 2) =>
  toStations({
    metadata: { generated_at: ago(minutesOld) },
    features: [
      {
        geometry: { coordinates: [-79.019574, 48.246759] },
        properties: {
          Name: saved.n,
          brand: saved.b,
          Address: saved.a,
          Region: saved.r,
          Prices: [
            { GasType: 'Régulier', Price: regular, IsAvailable: true },
            { GasType: 'Super', Price: '204.4¢', IsAvailable: true },
          ],
        },
      },
      { geometry: { coordinates: [0, 0] }, properties: { Name: 'Hub Régie' } },
    ],
  })
const unreachable = async () => {
  throw new Error('unreachable')
}

describe('the latest prices', () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW, toFake: ['Date'] }))
  afterEach(() => void vi.useRealTimers())

  it('are ours while they are fresh, and the Régie is left alone', async () => {
    const readFeed = vi.fn(() => feed('170.9¢'))
    const latest = await followPrices(async () => ours(59), readFeed)()
    expect(latest).toEqual({ stations: [toStation(saved)], pricesAt: NOW - 59 * MINUTE, outOfDateSince: null })
    expect(readFeed).not.toHaveBeenCalled()
  })

  it("are the Régie's when ours are more than an hour old, for the same stations", async () => {
    const latest = await followPrices(
      async () => ours(61),
      () => feed('170.9¢'),
    )()
    const { changedAt, ...station } = toStation(saved)
    expect(latest).toEqual({
      pricesAt: NOW - 2 * MINUTE,
      outOfDateSince: null,
      stations: [
        {
          ...station,
          prices: { R: 170.9, S: 204.4 },
          // the price that moved dates from the feed, the other one keeps the time we knew
          changedAt: { R: NOW - 2 * MINUTE, S: changedAt.S },
        },
      ],
    })
  })

  it("are the Régie's when ours cannot be loaded", async () => {
    const latest = await followPrices(unreachable, () => feed('170.9¢'))()
    expect(latest?.stations.map((s) => s.prices.R)).toEqual([170.9])
    expect(latest?.outOfDateSince).toBeNull()
  })

  it('stay ours, and say since when, if the feed is unreachable, broken or older', async () => {
    const asOurs = { stations: [toStation(saved)], pricesAt: NOW - 90 * MINUTE, outOfDateSince: NOW - 90 * MINUTE }
    const readSaved = async () => ours(90)
    const empty = () => toStations({ metadata: { generated_at: ago(2) }, features: [] })
    const undated = async () => ({ ...(await feed('170.9¢')), generatedAt: null })
    for (const readFeed of [unreachable, empty, undated, () => feed('170.9¢', 120)])
      expect(await followPrices(readSaved, readFeed)()).toEqual(asOurs)
  })

  it('are none when nothing can be loaded', async () => {
    expect(await followPrices(unreachable, unreachable)()).toBeNull()
  })

  it("follow the feed at the app's rhythm, and leave it once ours are fresh again", async () => {
    let minutesOld = 90
    const readFeed = vi.fn(() => feed('170.9¢'))
    const latestPrices = followPrices(async () => ours(minutesOld), readFeed)
    const first = await latestPrices()

    vi.setSystemTime(NOW + MINUTE) // coming back to the app a minute later
    expect(await latestPrices()).toEqual(first)
    expect(readFeed).toHaveBeenCalledTimes(1)

    vi.setSystemTime(NOW + 5 * MINUTE)
    const second = await latestPrices()
    expect(readFeed).toHaveBeenCalledTimes(2)
    expect(second?.stations[0].changedAt).toEqual(first?.stations[0].changedAt) // the price did not change again

    vi.setSystemTime(NOW + 10 * MINUTE)
    minutesOld = 1
    expect((await latestPrices())?.stations).toEqual([toStation(saved)])
    expect(readFeed).toHaveBeenCalledTimes(2)
  })
})

describe('prices on screen', () => {
  it('turn out of date an hour after they date from, without waiting for an answer', () => {
    const shown = { stations: [toStation(saved)], pricesAt: NOW - 59 * MINUTE, outOfDateSince: null }
    expect(aged(shown, NOW)).toBe(shown)
    expect(aged(shown, NOW + 2 * MINUTE)).toEqual({ ...shown, outOfDateSince: NOW - 59 * MINUTE })
  })

  describe('are said to be out of date by a timer', () => {
    afterEach(() => void vi.useRealTimers())
    const shown = { stations: [toStation(saved)], pricesAt: NOW, outOfDateSince: null }

    it('the moment they turn an hour old', () => {
      vi.useFakeTimers({ now: NOW })
      const then = vi.fn()
      whenOutOfDate(shown, then)
      vi.advanceTimersByTime(OUT_OF_DATE_AFTER_MS)
      expect(then).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(then).toHaveBeenCalledOnce()
      expect(aged(shown)).not.toBe(shown)
    })

    it('that waits for the rest when it fires a hair before the clock says so', () => {
      vi.useFakeTimers({ now: NOW })
      const then = vi.fn()
      whenOutOfDate(shown, then)
      // the clock falls 3 ms behind the timers: when the timer fires, the prices are not quite an hour old
      const timers = Date.now
      vi.spyOn(Date, 'now').mockImplementation(() => timers() - 3)
      vi.advanceTimersByTime(OUT_OF_DATE_AFTER_MS + 1)
      expect(then).not.toHaveBeenCalled()
      expect(aged(shown)).toBe(shown)
      vi.advanceTimersByTime(3)
      expect(then).toHaveBeenCalledOnce()
    })

    it('that can be cancelled', () => {
      vi.useFakeTimers({ now: NOW })
      const then = vi.fn()
      whenOutOfDate(shown, then)()
      vi.advanceTimersByTime(2 * OUT_OF_DATE_AFTER_MS)
      expect(then).not.toHaveBeenCalled()
    })
  })
})
