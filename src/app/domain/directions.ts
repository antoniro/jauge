// "Y aller": a link that opens directions to a station in the person's maps app.
import type { Point } from './station'

export const directionsUrl = (to: Point) => `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lon}`
