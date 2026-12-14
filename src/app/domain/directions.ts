// "Y aller": a link that opens directions to a station in the person's maps app.
import type { Point } from './station'

export type RouteApp = 'google' | 'waze' | 'apple'

export function directionsUrl(app: RouteApp, to: Point): string {
  const at = `${to.lat},${to.lon}`
  if (app === 'waze') return `https://waze.com/ul?ll=${at}&navigate=yes`
  if (app === 'apple') return `https://maps.apple.com/?daddr=${at}&dirflg=d`
  return `https://www.google.com/maps/dir/?api=1&destination=${at}`
}

/** Keep the chosen departure and destination when opening the full trip in Google Maps. */
export function tripDirectionsUrl(from: Point, station: Point, end: Point) {
  const coordinates = (p: Point) => p.lat + ',' + p.lon
  const params = new URLSearchParams({
    api: '1',
    origin: coordinates(from),
    destination: coordinates(end),
    waypoints: coordinates(station),
    travelmode: 'driving',
  })
  return 'https://www.google.com/maps/dir/?' + params
}
