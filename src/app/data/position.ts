// The person's position, asked from their device.
import type { Point } from '../domain/station'

/** Resolves with the position, or rejects with what to tell the person. */
export function devicePosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    // browsers only give a position to pages served over https
    if (!navigator.geolocation || !window.isSecureContext) {
      reject('La localisation n’est pas offerte sur cette page.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (error) =>
        reject(
          error.code === error.PERMISSION_DENIED
            ? 'Position refusée. Autorise la localisation pour ton navigateur dans les réglages du téléphone.'
            : 'Position introuvable.',
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
    )
  })
}
