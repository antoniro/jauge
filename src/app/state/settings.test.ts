import { describe, expect, it } from 'vitest'
import { settingsFrom } from './settings'

describe('the settings kept between visits', () => {
  it('are the defaults the first time', () => {
    expect(settingsFrom(null)).toMatchObject({ consumption: 8, consumptionMode: 'average', consumptionSplit: null })
  })

  it('kept before the detour could be counted one way: there and back, as it always was', () => {
    expect(settingsFrom({ consumption: 7 })).toMatchObject({ consumption: 7, detourCounted: 'roundTrip' })
    expect(settingsFrom({ detourCounted: 'oneWay' })).toMatchObject({ detourCounted: 'oneWay' })
  })

  it('kept before the mode was a setting: a pair meant it was in use, its average stays the average', () => {
    const pair = { city: 4.5, highway: 5.2 }
    expect(settingsFrom({ consumption: 4.8, consumptionSplit: pair })).toMatchObject({
      consumption: 4.8,
      consumptionMode: 'split',
      consumptionSplit: pair,
    })
    expect(settingsFrom({ consumption: 11, consumptionSplit: null })).toMatchObject({
      consumption: 11,
      consumptionMode: 'average',
      consumptionSplit: null,
    })
  })

  it('keep a pair while the average is in use', () => {
    const pair = { city: 4.5, highway: 5.2 }
    expect(settingsFrom({ consumption: 7, consumptionMode: 'average', consumptionSplit: pair })).toMatchObject({
      consumption: 7,
      consumptionMode: 'average',
      consumptionSplit: pair,
    })
  })
})
