// The person's position, asked from their device.
import type { Point } from '../domain/station'

/** Resolves with the position, or rejects with what to tell the person. */
export function devicePosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject('La localisation n’est pas offerte par ce navigateur.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      () => reject('Position introuvable.'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )
  })
}
