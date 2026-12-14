import { describe, expect, it } from 'vitest'
import { STOPS, stopsFor } from './tour'

const ranking = { cards: true, overview: false }
const overview = { cards: false, overview: true }
const nothing = { cards: false, overview: false }

describe('the tour', () => {
  it('around the person: the reference, the place and the trip, the fill-up, the settings', () => {
    expect(stopsFor(ranking, [])).toEqual(['reference', 'trip', 'fill', 'settings'])
  })

  it('in the overview of a place: tap where you start, then the place and the trip, the fill-up and the settings', () => {
    expect(stopsFor(overview, [])).toEqual(['prices', 'trip', 'fill', 'settings'])
  })

  it('in a place chosen by hand, the reference gets its stop the first time cards show', () => {
    expect(stopsFor(ranking, ['prices', 'trip', 'fill', 'settings'])).toEqual(['reference'])
  })

  it('someone who started from their position is told about the overview the first time they see one', () => {
    expect(stopsFor(overview, ['reference', 'trip', 'fill', 'settings'])).toEqual(['prices'])
  })

  it('someone who took the tour before the trip planner was there has that one stop left', () => {
    expect(stopsFor(ranking, ['prices', 'reference', 'fill', 'settings'])).toEqual(['trip'])
    expect(stopsFor(overview, ['prices', 'reference', 'fill', 'settings'])).toEqual(['trip'])
  })

  it('nothing on screen to point at: no tour', () => {
    expect(stopsFor(nothing, [])).toEqual([])
  })

  it('every stop seen (the tour done, or skipped): no tour, whatever shows', () => {
    expect(stopsFor(ranking, STOPS)).toEqual([])
    expect(stopsFor(overview, STOPS)).toEqual([])
  })
})
