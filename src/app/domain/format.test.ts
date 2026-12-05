import { describe, expect, it } from 'vitest'
import { detourWords, fmtDetourKm, fmtDistance, fmtKm, fmtMoney, fmtPrice, signedCents } from './format'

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
    expect(fmtDetourKm(0.047, 2, true)).toBe('moins de 0,1')
    expect(fmtDetourKm(0.047, -2, true)).toBe('moins de 0,1')
    expect(fmtDetourKm(0.03, 0, true)).toBe('≈ 0,0')
    expect(fmtDetourKm(0.06, 3, true)).toBe('≈ 0,1')
    expect(fmtDetourKm(2.36, 61, true)).toBe('≈ 2,4')
  })
  it('a station is "Moins de route" only when the driving it saves is worth a cent', () => {
    expect(detourWords(-6.2, -83, true, 'roundTrip')).toEqual({
      label: 'Moins de route',
      distance: '≈ 6,2 km de moins',
      way: 'aller-retour',
    })
    expect(detourWords(2.36, 61, true, 'roundTrip')).toEqual({
      label: 'Détour',
      distance: '≈ 2,4 km de plus',
      way: 'aller-retour',
    })
    // two stations metres apart: no cent of driving either way, so no detour at all
    const none = { label: 'Détour', distance: '≈ 0,0 km de plus', way: 'aller-retour' }
    expect(detourWords(-0.02, 0, true, 'roundTrip')).toEqual(none)
    expect(detourWords(0, 0, true, 'roundTrip')).toEqual(none)
    expect(detourWords(-0.047, -2, true, 'roundTrip').distance).toBe('moins de 0,1 km de moins')
  })
  it('road distances are written without "≈"; only estimates carry it', () => {
    expect(fmtDistance(4.24, false)).toBe('4,2 km')
    expect(fmtDistance(4.24, true)).toBe('≈ 4,2 km')
    expect(detourWords(2.36, 61, false, 'roundTrip')).toEqual({
      label: 'Détour',
      distance: '2,4 km de plus',
      way: 'aller-retour',
    })
    expect(detourWords(-0.047, -2, false, 'roundTrip').distance).toBe('moins de 0,1 km de moins')
  })
  it('by road, the line says which way the kilometres go, and the amount says what the fuel costs', () => {
    // farther, but by the highway: it burns less than the town route to the reference
    expect(detourWords(2, -5, false, 'roundTrip')).toEqual({
      label: 'Détour',
      distance: '2,0 km de plus',
      way: 'aller-retour',
    })
    // closer, but through town: it burns more
    expect(detourWords(-2, 4, false, 'roundTrip')).toEqual({
      label: 'Moins de route',
      distance: '2,0 km de moins',
      way: 'aller-retour',
    })
    // a few metres closer, and a cent dearer: still closer
    expect(detourWords(-0.03, 2, false, 'roundTrip')).toEqual({
      label: 'Moins de route',
      distance: 'moins de 0,1 km de moins',
      way: 'aller-retour',
    })
  })
  it('says the driving was counted one way when the person counts it so', () => {
    expect(detourWords(1.18, 30, false, 'oneWay')).toEqual({
      label: 'Détour',
      distance: '1,2 km de plus',
      way: 'aller simple',
    })
    expect(detourWords(-3.1, -40, true, 'oneWay')).toEqual({
      label: 'Moins de route',
      distance: '≈ 3,1 km de moins',
      way: 'aller simple',
    })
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
