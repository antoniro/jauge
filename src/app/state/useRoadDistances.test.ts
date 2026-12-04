import { describe, expect, it } from 'vitest'
import { HERE, station } from '../testing/stations'
import type { Answered, Asked } from './useRoadDistances'
import { progress, received } from './useRoadDistances'

const near = [station('a', 0.01, 150), station('b', 0.02, 150), station('c', 0.2, 150)]
const from = `${HERE.lat},${HERE.lon}`
const asked = (km: number, ids: string[]): Asked => ({ from, km, ids: new Set(ids) })
const nothing: Answered = { roads: null, asked: null, unavailable: false, retry: false }

describe('the road distances asked for', () => {
  const ten = asked(10, ['a', 'b'])
  const measured = received(nothing, ten, {
    id: 1,
    from: HERE,
    distances: [
      ['a', 1.5, 0],
      ['b', 2.9, 1],
    ],
    retry: false,
  })

  it('are in once the answer covers the question', () => {
    expect(progress(measured, from, 10, near.slice(0, 2))).toEqual({
      covered: true,
      measuring: false,
      unavailable: false,
    })
  })

  it('a tile that could not be had: nothing is final yet, and nothing is asked again before the minute', () => {
    const missing = received(nothing, ten, { id: 1, from: HERE, distances: [], retry: true })
    expect(progress(missing, from, 10, near.slice(0, 2))).toEqual({
      covered: true,
      measuring: true,
      unavailable: false,
    })
  })

  it('a tile that could not be had for a wider area keeps the distances already measured from the same point', () => {
    const wider = received(measured, asked(25, ['a', 'b', 'c']), { id: 2, from: HERE, distances: [], retry: true })
    expect(wider.roads).toBe(measured.roads)
    expect(progress(wider, from, 25, near)).toMatchObject({ covered: true, measuring: true })
  })

  it('from another point, the distances measured before are of no use', () => {
    const elsewhere = { lat: HERE.lat + 0.01, lon: HERE.lon }
    const question = { ...ten, from: `${elsewhere.lat},${elsewhere.lon}` }
    const missing = received(measured, question, { id: 2, from: elsewhere, distances: [], retry: true })
    expect(missing.roads?.from).toEqual(elsewhere)
    expect(missing.roads?.byId.size).toBe(0)
  })

  it('without road tiles at all, estimates are all there will be: nothing waits', () => {
    const none = received(nothing, ten, { id: 1, from: HERE, distances: null, retry: true })
    expect(progress(none, from, 10, near.slice(0, 2))).toEqual({ covered: true, measuring: false, unavailable: true })
  })
})
