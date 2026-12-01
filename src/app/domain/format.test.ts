import { describe, expect, it } from 'vitest'
import { fmtKm, fmtMoney, fmtPrice, isNothing, signedMoney } from './format'

describe('how numbers are written', () => {
  it('prices like station signs, with one decimal and a comma', () => {
    expect(fmtPrice(171.9)).toBe('171,9')
    expect(fmtPrice(150)).toBe('150,0')
  })
  it('money with two decimals', () => {
    expect(fmtMoney(12.055)).toBe('12,06')
  })
  it('distances with one decimal under 10 km, none above', () => {
    expect(fmtKm(8.26)).toBe('8,3')
    expect(fmtKm(12.4)).toBe('12')
  })
})

describe('savings with their sign', () => {
  it('gains get a plus, losses a real minus sign', () => {
    expect(signedMoney(1.53)).toBe('+1,53')
    expect(signedMoney(-0.4)).toBe('−0,40')
  })
  it('an amount that rounds to zero has no sign, and counts as nothing', () => {
    expect(signedMoney(-0.004)).toBe('0,00')
    expect(signedMoney(0.004)).toBe('0,00')
    expect(isNothing(-0.004)).toBe(true)
    expect(isNothing(-0.006)).toBe(false)
  })
})
