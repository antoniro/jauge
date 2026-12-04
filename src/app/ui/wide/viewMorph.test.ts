import { describe, expect, it } from 'vitest'
import { morphs } from './viewMorph'

const cards = { view: 'cards', ranked: true, detailsOpen: false } as const
const list = { view: 'list', ranked: true, detailsOpen: false } as const

describe('the cards turning into rows', () => {
  it('plays when a ranking is switched from its cards to its list, and back', () => {
    expect(morphs(cards, list)).toBe(true)
    expect(morphs(list, cards)).toBe(true)
  })

  it('does not play when the stations arrive: nothing was on screen to turn into anything', () => {
    expect(morphs({ view: 'none', ranked: false, detailsOpen: false }, list)).toBe(false)
    expect(morphs({ view: 'none', ranked: false, detailsOpen: false }, cards)).toBe(false)
  })

  it('does not play between the overview of a place and a ranking', () => {
    expect(morphs({ view: 'list', ranked: false, detailsOpen: false }, cards)).toBe(false)
    expect(morphs(cards, { view: 'list', ranked: false })).toBe(false)
  })

  it('does not play while details are folding back: a card half open has no picture', () => {
    expect(morphs({ ...cards, detailsOpen: true }, list)).toBe(false)
    expect(morphs({ ...list, detailsOpen: true }, cards)).toBe(false)
  })

  it('does not play when the view stays the same', () => {
    expect(morphs(list, list)).toBe(false)
  })
})
