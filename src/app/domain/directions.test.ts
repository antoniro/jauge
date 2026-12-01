import { describe, expect, it } from 'vitest'
import { directionsUrl } from './directions'

describe('"Y aller"', () => {
  const station = { lat: 45.5, lon: -73.5 }
  it('opens directions to the station in the app the person chose', () => {
    expect(directionsUrl('google', station)).toBe('https://www.google.com/maps/dir/?api=1&destination=45.5,-73.5')
    expect(directionsUrl('waze', station)).toBe('https://waze.com/ul?ll=45.5,-73.5&navigate=yes')
    expect(directionsUrl('apple', station)).toBe('https://maps.apple.com/?daddr=45.5,-73.5&dirflg=d')
  })
})
