import { describe, expect, it } from 'vitest'
import { WIDE, WIDE_FROM, cardsThatFit, columnWidth, mapCover, phoneCardWidth, reportBottom } from './layout'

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

describe('the column of stations of a wide screen', () => {
  it('is tight on a laptop and only a little wider on a big monitor: the map takes the rest', () => {
    expect(columnWidth(WIDE_FROM)).toBe(356)
    expect(columnWidth(1280)).toBe(356)
    expect(columnWidth(1440)).toBe(380)
    expect(columnWidth(1536)).toBe(380)
    expect(columnWidth(1920)).toBe(400)
    expect(columnWidth(2560)).toBe(420)
  })

  it('shows three whole cards from about 860 px of height, two in a shorter window', () => {
    expect(cardsThatFit(720)).toBe(2)
    expect(cardsThatFit(800)).toBe(2)
    expect(cardsThatFit(860)).toBe(3)
    expect(cardsThatFit(900)).toBe(3)
    expect(cardsThatFit(1080)).toBe(3)
    expect(cardsThatFit(1200)).toBe(4)
    expect(cardsThatFit(1440)).toBe(5)
  })

  it('covers the same part of the map whatever is open: the map never has to make room', () => {
    const cover = mapCover(1440, { cards: true, list: true })
    expect(cover).toEqual({ top: WIDE.controls + WIDE.signRoom, bottom: WIDE.edge, left: WIDE.edge + 380 })
    expect(mapCover(1440, { cards: false, list: false })).toEqual(cover)
  })
})

describe('what covers the map on a phone', () => {
  it('is the top controls with room under them for a sign, and at the bottom the cards over the head of the list', () => {
    expect(mapCover(null, { cards: false, list: false })).toEqual({ top: 96, bottom: 0, left: 0 })
    expect(mapCover(null, { cards: false, list: true })).toEqual({ top: 96, bottom: 80, left: 0 })
    expect(mapCover(null, { cards: true, list: true })).toEqual({ top: 96, bottom: 324, left: 0 })
  })
})

describe('the price report of a wide screen', () => {
  it('hangs level with the button that opened it', () => {
    // a button ending 500 px down a window of 860: the panel ends 8 px under it
    expect(reportBottom(500, 240, 860)).toBe(352)
  })

  it('stays whole under the row of controls when its button is near the top, however tall it is', () => {
    // level with a button ending at 150 px, a panel of 300 would start at 142 - 300: it stops under the controls
    expect(reportBottom(150, 300, 860)).toBe(860 - WIDE.controls - 8 - 300)
    expect(reportBottom(150, 420, 860)).toBe(860 - WIDE.controls - 8 - 420)
  })

  it('never touches the bottom of the window, for a button at the very bottom or scrolled out under it', () => {
    expect(reportBottom(850, 240, 860)).toBe(WIDE.edge)
    expect(reportBottom(1200, 240, 860)).toBe(WIDE.edge)
  })
})
