import { describe, expect, it } from 'vitest'
import { along, morphs, springPath } from './viewMorph'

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

describe('the spring the picture follows, worked out in advance', () => {
  const spring = { stiffness: 250, damping: 29, mass: 1 }

  it('goes from where it starts to where it ends, at sixty points a second, and comes to rest in about half a second', () => {
    const path = springPath(0, 1, spring)
    expect(path.at[0]).toBe(0)
    expect(path.at.at(-1)).toBe(1)
    expect(path.ms).toBeCloseTo(((path.at.length - 1) * 1000) / 60)
    expect(path.ms).toBeGreaterThan(350)
    expect(path.ms).toBeLessThan(700)
    // without a bounce worth seeing
    expect(Math.max(...path.at)).toBeLessThan(1.01)
  })

  it('goes back the same way, from wherever it was stopped', () => {
    const back = springPath(0.6, 0, spring)
    expect(back.at[0]).toBe(0.6)
    expect(back.at.at(-1)).toBe(0)
    expect(along(back, 0)).toBe(0.6)
    expect(along(back, back.ms)).toBe(0)
    expect(along(back, back.ms / 2)).toBeLessThan(0.6)
  })
})
