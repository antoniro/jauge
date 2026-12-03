// The person's position, asked from their device.
import type { Point } from '../domain/station'

const OPTIONS: PositionOptions = { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }

const offered = () => Boolean(navigator.geolocation) && window.isSecureContext

/** Resolves with the position, or rejects with what to tell the person. */
export function devicePosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    // browsers only give a position to pages served over https
    if (!offered()) {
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
      OPTIONS,
    )
  })
}

/**
 * Calls `moved` each time the device reports a position, until the returned function is called. A failure is
 * silent: the last known position stays, as it would if the person stood still.
 */
export function followDevicePosition(moved: (position: Point) => void): () => void {
  if (!offered()) return () => {}
  const id = navigator.geolocation.watchPosition(
    ({ coords }) => moved({ lat: coords.latitude, lon: coords.longitude }),
    () => {},
    OPTIONS,
  )
  return () => navigator.geolocation.clearWatch(id)
}
