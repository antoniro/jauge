import { describe, expect, it } from 'vitest'
import { announcedAtFirst, toAnnounce, toldByTour } from './whatsNew'

describe('what is new', () => {
  it('someone new is told nothing: the tour shows them everything', () => {
    expect(announcedAtFirst(null, false)).toEqual(['trip'])
  })

  it('someone who used Jauge before has the trip planner to hear of', () => {
    expect(announcedAtFirst(null, true)).toEqual([])
  })

  it('what was kept decides from then on, whoever comes back', () => {
    expect(announcedAtFirst(['trip'], true)).toEqual(['trip'])
    expect(announcedAtFirst([], false)).toEqual([])
    expect(announcedAtFirst(['gone', 'trip'], true)).toEqual(['trip'])
  })

  it('the tour down to the trip stop alone, for someone not told yet: announced in its place', () => {
    expect(toAnnounce(['trip'], [])).toBe('trip')
  })

  it('once seen, or for someone new, that stop is an ordinary stop of the tour', () => {
    expect(toAnnounce(['trip'], ['trip'])).toBeNull()
  })

  it('no announcement over a tour of several stops, another stop alone, or no tour', () => {
    expect(toAnnounce(['reference', 'trip'], [])).toBeNull()
    expect(toAnnounce(['prices'], [])).toBeNull()
    expect(toAnnounce([], [])).toBeNull()
  })

  it('a tour of several stops that tells of the trip planner has announced it', () => {
    expect(toldByTour(['prices', 'trip'], [])).toEqual(['trip'])
    expect(toldByTour(['prices', 'trip'], ['trip'])).toEqual([])
    expect(toldByTour(['trip'], [])).toEqual([])
    expect(toldByTour(['fill', 'settings'], [])).toEqual([])
  })
})
