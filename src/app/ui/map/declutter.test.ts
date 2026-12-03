import { describe, expect, it } from 'vitest'
import type { Box } from './declutter'
import {
  REFERENCE_PLACES,
  claim,
  clearDots,
  dotBody,
  dotBox,
  free,
  nameLines,
  positionBox,
  signBox,
  sureBubbleBox,
} from './declutter'

const box = (x: number, y: number): Box => ({ x, y, width: 10, height: 10 })

describe('claiming space on the map', () => {
  it('goes to whoever asks first', () => {
    const taken: Box[] = []
    expect(claim(taken, box(0, 0))).toBe(true)
    expect(claim(taken, box(5, 5))).toBe(false) // overlaps the first
    expect(claim(taken, box(20, 0))).toBe(true)
    expect(taken).toHaveLength(2)
  })
  it('lets two things touch without overlapping', () => {
    const taken: Box[] = []
    claim(taken, box(0, 0))
    expect(claim(taken, box(10, 0))).toBe(true)
  })
})

describe("a bubble's name", () => {
  // every letter 6 px wide
  const widthOf = (text: string) => text.length * 6

  it('is on one line when it fits', () => {
    expect(nameLines('Montréal', widthOf)).toEqual({ lines: 1, width: 48 })
  })
  it('takes two lines of about the same length when it does not, cut after a hyphen or a space', () => {
    // "Saint-Jean-" over "sur-Richelieu"
    expect(nameLines('Saint-Jean-sur-Richelieu', widthOf)).toEqual({ lines: 2, width: 13 * 6 })
    // "Le Plateau-" over "Mont-Royal"
    expect(nameLines('Le Plateau-Mont-Royal', widthOf)).toEqual({ lines: 2, width: 11 * 6 })
  })
  it('is never wider than the styles let it be, however long', () => {
    expect(nameLines('Sainte-Catherine-de-la-Jacques-Cartier', widthOf)).toEqual({ lines: 2, width: 88 })
  })
  it('makes the bubble wider or taller, around the same spot', () => {
    const short = sureBubbleBox(100, 100, 'Laval', widthOf)
    const long = sureBubbleBox(100, 100, 'Saint-Jean-sur-Richelieu', widthOf)
    expect(long.width).toBeGreaterThan(short.width)
    expect(long.height).toBeGreaterThan(short.height)
    for (const box of [short, long]) {
      expect(box.x + box.width / 2).toBe(100)
      expect(box.y + box.height / 2).toBe(100)
    }
  })
})

describe('the small dots of the stations', () => {
  it('are drawn when they are clear of each other', () => {
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 0, y: 10 },
        ],
        5,
        [],
      ),
    ).toEqual([true, true, true])
  })
  it('never overlap: of two that would touch, the first (the more important) is the one drawn', () => {
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 9, y: 0 },
          { x: 20, y: 0 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false, true])
    // across the corner of a square too
    expect(
      clearDots(
        [
          { x: 9.9, y: 9.9 },
          { x: 10.1, y: 10.1 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false])
  })
  it('a dot left out does not push away the next one', () => {
    // the second touches the first and is left out; the third only touched the second
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 8, y: 0 },
          { x: 16, y: 0 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false, true])
  })
  it('are left out as soon as any part of them is under a sign or a bubble: no sliver peeks out', () => {
    const sign: Box = { x: 0, y: 0, width: 60, height: 30 }
    const dots = [
      { x: 30, y: 15 }, // under it
      { x: 62, y: 15 }, // half under its edge
      { x: 64.9, y: 15 }, // a sliver under its edge
      { x: 65, y: 15 }, // touching it
      { x: 80, y: 15 }, // clear
    ]
    expect(clearDots(dots, 5, [sign])).toEqual([false, false, false, true, true])
  })
})

describe('the dot a sign shrinks to', () => {
  const sign = signBox(100, 100, false, false)

  it('is drawn whole or not at all: under the edge of a sign, it is not', () => {
    // a station right beside the first one: its dot would be half under the sign
    expect(free([sign], dotBody(128, 100))).toBe(false)
    // far enough beside it, the dot is whole
    expect(free([sign], dotBody(138, 100))).toBe(true)
    // and so is one under the foot of the sign
    expect(free([sign], dotBody(100, 114))).toBe(true)
  })
  it("never touches another dot, the person's own included", () => {
    const dots: Box[] = [positionBox(100, 100)]
    expect(claim(dots, dotBox(104, 110))).toBe(false)
    expect(claim(dots, dotBox(130, 110))).toBe(true)
    expect(claim(dots, dotBox(140, 112))).toBe(false)
  })
})

describe('the reference sign', () => {
  const taken = (boxes: Box[]) => [...boxes]
  const placeFor = (x: number, y: number, others: Box[]) =>
    REFERENCE_PLACES.find(({ side, push }) => free(taken(others), signBox(x, y, false, true, side, push)))

  it('stands on its station when nothing is in the way', () => {
    expect(placeFor(100, 100, [])).toEqual({ side: 'above', push: 0 })
  })
  it("hangs under its station when the best station's sign has the place above", () => {
    // the best station is 40 px to the north-east: its sign is where the reference's would stand
    const best = signBox(130, 70, false, false)
    expect(placeFor(100, 100, [best])).toEqual({ side: 'below', push: 0 })
  })
  it('sits beside its station when the places above and below are taken', () => {
    const [above, below] = [signBox(100, 95, false, false), signBox(100, 150, false, false)]
    expect(placeFor(100, 100, [above, below])?.side).toBe('right')
  })
  it('moves away a step at a time when the two stations are on one spot, until it is clear of the other sign', () => {
    // the best station is 17 px east and 18 px south, and selected: its sign covers the reference station itself
    const best = signBox(117, 118, true, false)
    const place = placeFor(100, 100, [best])!
    expect(place.push).toBeGreaterThan(0)
    const box = signBox(100, 100, false, true, place.side, place.push)
    expect(free([best], box)).toBe(true)
    // it stays close: no further than a sign's height from where it would have been
    expect(place.push).toBeLessThanOrEqual(48)
  })
  it('keeps the same size wherever it goes', () => {
    for (const { side, push } of REFERENCE_PLACES) {
      expect(signBox(0, 0, false, true, side, push)).toMatchObject({ width: 74, height: 52 })
    }
  })
})
