import { describe, expect, it } from 'vitest'
import { monthsBetween, parseHistory, priceAt, priceLine } from './history'

const at = (iso: string) => Date.parse(iso)
const csv = `2026-11-26T20:25:00Z,R,149.9
2026-11-26T20:25:00Z,S,176.9
2026-11-27T11:05:00Z,R,152.9
2026-11-27T21:40:00Z,D,
not a line
2026-11-27T16:00:00Z,R,151.4
`

describe('reading a history file', () => {
  it('keeps the lines of one fuel, oldest first', () => {
    expect(parseHistory(csv, 'R')).toEqual([
      { at: at('2026-11-26T20:25:00Z'), price: 149.9 },
      { at: at('2026-11-27T11:05:00Z'), price: 152.9 },
      { at: at('2026-11-27T16:00:00Z'), price: 151.4 },
    ])
  })
  it('reads an empty price as "no longer sold"', () => {
    expect(parseHistory(csv, 'D')).toEqual([{ at: at('2026-11-27T21:40:00Z'), price: null }])
  })
  it('gives nothing for an empty file', () => {
    expect(parseHistory('', 'R')).toEqual([])
  })
})

describe('which monthly files cover a period', () => {
  it('is one month inside a month', () => {
    expect(monthsBetween(at('2026-11-05T00:00:00Z'), at('2026-11-26T00:00:00Z'))).toEqual(['2026-11'])
  })
  it('spans months and years', () => {
    expect(monthsBetween(at('2026-12-20T00:00:00Z'), at('2027-01-19T00:00:00Z'))).toEqual(['2026-12', '2027-01'])
    expect(monthsBetween(at('2027-01-30T12:00:00Z'), at('2027-03-01T12:00:00Z'))).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
    ])
  })
})

describe('the price at a moment', () => {
  const r = parseHistory(csv, 'R')
  it('is the last change before it', () => {
    expect(priceAt(r, at('2026-11-27T12:00:00Z'))).toBe(152.9)
    expect(priceAt(r, at('2026-11-28T00:00:00Z'))).toBe(151.4)
  })
  it('is unknown before the first line', () => {
    expect(priceAt(r, at('2026-11-20T00:00:00Z'))).toBeNull()
  })
})

describe('the line a chart draws', () => {
  const r = parseHistory(csv, 'R')
  it('starts at the left edge with the price in force, then follows each change', () => {
    const from = at('2026-11-27T00:00:00Z')
    expect(priceLine(r, from, at('2026-11-28T00:00:00Z'))).toEqual([
      { at: from, price: 149.9 },
      { at: at('2026-11-27T11:05:00Z'), price: 152.9 },
      { at: at('2026-11-27T16:00:00Z'), price: 151.4 },
    ])
  })
  it('starts later when the history is younger than the period', () => {
    const line = priceLine(r, at('2026-11-20T00:00:00Z'), at('2026-11-28T00:00:00Z'))
    expect(line).toHaveLength(3)
    expect(line[0].at).toBe(at('2026-11-26T20:25:00Z'))
  })
  it('leaves out what comes after the period', () => {
    expect(priceLine(r, at('2026-11-27T00:00:00Z'), at('2026-11-27T12:00:00Z'))).toHaveLength(2)
  })
  it('is flat when the price did not change during the period', () => {
    const from = at('2026-12-20T00:00:00Z')
    expect(priceLine(r, from, at('2026-12-27T00:00:00Z'))).toEqual([{ at: from, price: 151.4 }])
  })
  it('keeps the last price while a fuel is not sold', () => {
    const gap = [...r, { at: at('2026-11-27T18:00:00Z'), price: null }]
    expect(priceLine(gap, at('2026-11-27T17:00:00Z'), at('2026-11-28T00:00:00Z'))).toEqual([
      { at: at('2026-11-27T17:00:00Z'), price: 151.4 },
    ])
  })
  it('is empty when there is no history', () => {
    expect(priceLine([], 0, 1)).toEqual([])
  })
})
