import { describe, expect, it } from 'vitest'
import { phoneCardWidth } from './layout'

describe("a card of the phone's row", () => {
  it('keeps the width its content is set for on the usual phones, the big ones showing more of its neighbours', () => {
    expect(phoneCardWidth(360)).toBe(326)
    expect(phoneCardWidth(375)).toBe(326)
    expect(phoneCardWidth(390)).toBe(326)
    expect(phoneCardWidth(414)).toBe(326)
    expect(phoneCardWidth(426)).toBe(326)
  })

  it('widens on the widest phones, leaving 50 px on each side for its neighbours', () => {
    expect(phoneCardWidth(430)).toBe(330)
    expect(phoneCardWidth(440)).toBe(340)
  })

  it('stops widening at 400 px, where more of its neighbours shows instead', () => {
    expect(phoneCardWidth(500)).toBe(400)
    expect(phoneCardWidth(768)).toBe(400)
  })

  it('narrows on a narrow phone, never closer than 16 px to the edges of the screen', () => {
    expect(phoneCardWidth(344)).toBe(312)
    expect(phoneCardWidth(320)).toBe(288)
  })
})
