import { describe, expect, it } from 'vitest'
import type { Box } from './declutter'
import { claim, nameLines, sureBubbleBox } from './declutter'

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
