import { describe, expect, it } from 'vitest'
import { linePath } from './chartLine'

describe("the price chart's line", () => {
  it('is flat when the price never changed', () => {
    expect(linePath([{ x: 10, y: 40 }], 200, 7)).toBe('M10.0 40.0H200.0')
  })

  it('ramps from one price to the next around each change, bending only between the two', () => {
    const path = linePath(
      [
        { x: 10, y: 40 },
        { x: 100, y: 20 },
      ],
      200,
      7,
    )
    expect(path).toBe('M10.0 40.0H93.0C100.0 40.0 100.0 20.0 107.0 20.0H200.0')
  })

  it('shrinks the ramps of changes that are close together, so they never overlap', () => {
    const path = linePath(
      [
        { x: 10, y: 40 },
        { x: 100, y: 20 },
        { x: 104, y: 30 },
      ],
      200,
      7,
    )
    // 4 units apart: each ramp takes 2 on that side
    expect(path).toContain('H98.0C100.0 40.0 100.0 20.0 102.0 20.0')
    expect(path).toContain('H102.0C104.0 20.0 104.0 30.0 106.0 30.0')
  })

  it('is nothing without a price', () => {
    expect(linePath([], 200, 7)).toBe('')
  })
})
