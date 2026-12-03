import { describe, expect, it } from 'vitest'
import { detourWords, fmtDetourKm, fmtKm, fmtMoney, fmtPrice, signedCents } from './format'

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
  it('the driving behind a detour that costs something is never "0,0 km", and "moins de 0,1" is not rounded', () => {
    expect(fmtDetourKm(0.047, 2)).toBe('moins de 0,1')
    expect(fmtDetourKm(0.047, -2)).toBe('moins de 0,1')
    expect(fmtDetourKm(0.03, 0)).toBe('≈ 0,0')
    expect(fmtDetourKm(0.06, 3)).toBe('≈ 0,1')
    expect(fmtDetourKm(2.36, 61)).toBe('≈ 2,4')
  })
  it('a station is "Moins de route" only when the driving it saves is worth a cent', () => {
    expect(detourWords(-6.2, -83)).toEqual({ label: 'Moins de route', distance: '≈ 6,2 km de moins, aller-retour' })
    expect(detourWords(2.36, 61)).toEqual({ label: 'Détour', distance: '≈ 2,4 km de plus, aller-retour' })
    // two stations metres apart: no cent of driving either way, so no detour at all
    const none = { label: 'Détour', distance: '≈ 0,0 km de plus, aller-retour' }
    expect(detourWords(-0.02, 0)).toEqual(none)
    expect(detourWords(0, 0)).toEqual(none)
    expect(detourWords(-0.047, -2).distance).toBe('moins de 0,1 km de moins, aller-retour')
  })
})

describe('savings with their sign', () => {
  it('gains get a plus, losses a real minus sign', () => {
    expect(signedCents(153)).toBe('+1,53')
    expect(signedCents(-40)).toBe('−0,40')
  })
  it('zero has no sign', () => {
    expect(signedCents(0)).toBe('0,00')
    expect(signedCents(-0)).toBe('0,00')
  })
})
