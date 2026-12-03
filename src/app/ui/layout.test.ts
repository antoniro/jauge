import { describe, expect, it } from 'vitest'
import { phoneCardWidth } from './layout'

describe("a card of the phone's row", () => {
  it('keeps the width its content is set for on the usual phones', () => {
    expect(phoneCardWidth(360)).toBe(326)
    expect(phoneCardWidth(375)).toBe(326)
    expect(phoneCardWidth(390)).toBe(326)
  })

  it('widens on a wider phone, leaving 32 px on each side for its neighbours', () => {
    expect(phoneCardWidth(430)).toBe(366)
    expect(phoneCardWidth(440)).toBe(376)
  })

  it('stops widening at 400 px, where more of its neighbours shows instead', () => {
    expect(phoneCardWidth(464)).toBe(400)
    expect(phoneCardWidth(768)).toBe(400)
  })

  it('narrows on a narrow phone, never closer than 16 px to the edges of the screen', () => {
    expect(phoneCardWidth(344)).toBe(312)
    expect(phoneCardWidth(320)).toBe(288)
  })
})
