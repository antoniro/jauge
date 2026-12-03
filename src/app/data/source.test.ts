import { afterEach, describe, expect, it, vi } from 'vitest'
import { station } from '../testing/stations'
import type { ReadMonth } from './source'
import { loadFeed, loadHistory, loadSavedStations } from './source'

const at = (iso: string) => Date.parse(iso)
const since = Promise.resolve(at('2026-11-26T20:25:00Z'))
/** History files by month, and a record of which months were asked for. */
function saved(files: Record<string, string>) {
  const asked: string[] = []
  const read: ReadMonth = async (_id, month) => {
    asked.push(month)
    return files[month] ?? ''
  }
  return { asked, read }
}
const esso = station('esso', 0, 151.4, { changedAt: { R: at('2026-12-20T15:00:00Z') } })

describe("loading a station's price history", () => {
  it('reads the files of the months the period covers, and no month from before prices were collected', async () => {
    const { asked, read } = saved({})
    await loadHistory(esso, 'R', at('2026-12-10T00:00:00Z'), at('2027-01-10T00:00:00Z'), read, since)
    expect(asked).toEqual(['2026-12', '2027-01'])
    asked.length = 0
    await loadHistory(esso, 'R', at('2026-10-27T00:00:00Z'), at('2026-11-27T00:00:00Z'), read, since)
    expect(asked).toEqual(['2026-11'])
  })

  it('puts the changes of those months in order, counting once a line repeated at the top of the next month', async () => {
    const { read } = saved({
      '2027-01': '2027-01-28T10:00:00Z,R,150.9\n2027-01-28T10:00:00Z,S,175.9\n',
      '2027-02': '2027-01-28T10:00:00Z,R,150.9\n2027-02-08T09:00:00Z,R,151.4\n',
    })
    const changes = await loadHistory(esso, 'R', at('2027-01-10T00:00:00Z'), at('2027-02-10T00:00:00Z'), read, since)
    expect(changes).toEqual([
      { at: at('2027-01-28T10:00:00Z'), price: 150.9 },
      { at: at('2027-02-08T09:00:00Z'), price: 151.4 },
    ])
  })

  it('knows the price in force before the first change of the period, from the line the month file starts with', async () => {
    // changed on 20 December, then on 8 February: January has no file, February repeats December's line
    const { read } = saved({ '2027-02': '2026-12-20T15:00:00Z,R,149.9\n2027-02-08T09:00:00Z,R,151.4\n' })
    const changes = await loadHistory(esso, 'R', at('2027-01-10T00:00:00Z'), at('2027-02-10T00:00:00Z'), read, since)
    expect(changes[0]).toEqual({ at: at('2026-12-20T15:00:00Z'), price: 149.9 })
  })

  it('falls back on the station itself when its price did not change at all lately', async () => {
    const { read } = saved({})
    const changes = await loadHistory(esso, 'R', at('2027-03-10T00:00:00Z'), at('2027-04-10T00:00:00Z'), read, since)
    expect(changes).toEqual([{ at: at('2026-12-20T15:00:00Z'), price: 151.4 }])
  })

  it('ends with the price the station posts now, when the files do not have that change yet', async () => {
    const { read } = saved({ '2026-12': '2026-12-18T09:00:00Z,R,149.9\n' })
    const changes = await loadHistory(esso, 'R', at('2026-12-10T00:00:00Z'), at('2026-12-21T00:00:00Z'), read, since)
    expect(changes).toEqual([
      { at: at('2026-12-18T09:00:00Z'), price: 149.9 },
      { at: at('2026-12-20T15:00:00Z'), price: 151.4 },
    ])
  })

  it('has nothing for a fuel the station does not sell', async () => {
    const { read } = saved({})
    expect(await loadHistory(esso, 'D', at('2027-03-10T00:00:00Z'), at('2027-04-10T00:00:00Z'), read, since)).toEqual(
      [],
    )
  })
})

describe('loading the prices we collected', () => {
  afterEach(() => void vi.unstubAllGlobals())

  it('gives up on GitHub when it stalls, and takes the copy shipped with the site', async () => {
    const shipped = { generatedAt: '2026-11-26T20:00:00Z', stations: [] }
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.startsWith('https://raw.githubusercontent.com/')
        ? // never answers: only the time limit ends it
          new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
        : Promise.resolve(new Response(JSON.stringify(shipped))),
    )
    expect(await loadSavedStations(20)).toEqual(shipped)
  })

  /** An answer that starts, then sends nothing more: only the time limit ends it. */
  const stalled = () => ({
    ok: true,
    status: 200,
    json: () => new Promise(() => {}),
    text: () => new Promise(() => {}),
  })
  const shipped = { generatedAt: '2026-11-26T20:00:00Z', stations: [] }

  it('gives up on GitHub when its answer stalls after it began, and takes the copy shipped with the site', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.startsWith('https://raw.githubusercontent.com/') ? stalled() : new Response(JSON.stringify(shipped)),
    )
    expect(await loadSavedStations(20)).toEqual(shipped)
  })

  it('takes the copy shipped with the site when GitHub answers an error', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.startsWith('https://raw.githubusercontent.com/')
        ? new Response('', { status: 503 })
        : new Response(JSON.stringify(shipped)),
    )
    expect(await loadSavedStations(20)).toEqual(shipped)
  })

  it('fails in time when the copy shipped with the site stalls too, so the Régie can be asked', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.startsWith('https://raw.githubusercontent.com/') ? new Response('', { status: 503 }) : stalled(),
    )
    await expect(loadSavedStations(20)).rejects.toThrow()
  })
})

describe("loading the Régie's feed", () => {
  afterEach(() => void vi.unstubAllGlobals())

  it('gives up when its answer stalls after it began', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }))
    await expect(loadFeed(20)).rejects.toThrow()
  })

  it('gives up when it answers an error', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 }))
    await expect(loadFeed(20)).rejects.toThrow()
  })
})
