import { describe, expect, it } from 'vitest'
import type { Box } from './declutter'
import { claim } from './declutter'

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
