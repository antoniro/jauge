// "Y aller": a link that opens directions to a station in the person's maps app.
import type { Point } from './station'

export type RouteApp = 'google' | 'waze' | 'apple'

export function directionsUrl(app: RouteApp, to: Point): string {
  const at = `${to.lat},${to.lon}`
  if (app === 'waze') return `https://waze.com/ul?ll=${at}&navigate=yes`
  if (app === 'apple') return `https://maps.apple.com/?daddr=${at}&dirflg=d`
  return `https://www.google.com/maps/dir/?api=1&destination=${at}`
}
