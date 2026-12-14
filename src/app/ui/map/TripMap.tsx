import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Map, LngLatBounds, Marker, type GeoJSONSource } from 'maplibre-gl'
import { fmtPrice } from '../../domain/format'
import type { Station } from '../../domain/station'
import { styleUrl, cssColour, recolour, withoutPatterns } from './style'

interface Stop {
  station: Station
  price: number
}
type Road = [number, number][]

/** Room for the best stop's sign, which stands above its station. */
const FIT = { padding: { top: 46, bottom: 26, left: 34, right: 34 }, maxZoom: 15 }

/** A road as the map takes it; without one, nothing to draw. */
const drawn = (road?: Road): Parameters<GeoJSONSource['setData']>[0] =>
  road ? { type: 'LineString', coordinates: road } : { type: 'FeatureCollection', features: [] }

function pinned(className: string, words = '') {
  const element = document.createElement('div')
  element.className = className
  // MapLibre moves the element itself: what shows is inside it
  if (words) element.appendChild(document.createElement('span')).textContent = words
  return element
}

/**
 * The drive, its two ends, and the stops: the best one as an orange price sign, the others as dots.
 * With a best stop whose road is known (`stopPath`), the solid line is the drive through that stop, and the direct
 * drive stays under it as a faint dashed line, seen where the two part. Without one, the solid line is the direct drive.
 * The map's credits are written under it, where they hide nothing of the road. `children` is the line above them.
 */
export function TripMap({
  path,
  stopPath,
  best,
  others,
  dark,
  children,
}: {
  path: Road
  stopPath?: Road
  best?: Stop
  others: Stop[]
  dark: boolean
  children?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map | null>(null)
  const still = useReducedMotion()
  /** the map whose camera was already set once: from then on it glides to what changes */
  const framed = useRef<Map | null>(null)
  useEffect(() => {
    if (path.length < 2) return
    const bounds = new LngLatBounds(path[0], path[0])
    for (const point of path) bounds.extend(point)
    const made = new Map({
      container: box.current!,
      bounds,
      fitBoundsOptions: FIT,
      attributionControl: false,
      interactive: false,
    })
    made.setStyle(styleUrl(dark), { transformStyle: withoutPatterns })
    made.once('load', () => {
      recolour(made, dark)
      // the next effect gives the two lines their roads, and again each time the best stop changes
      made.addSource('direct', { type: 'geojson', data: drawn() })
      made.addSource('route', { type: 'geojson', data: drawn() })
      // faint enough to stay behind the drive, dark enough to be followed: one grey lighter in each theme
      made.addLayer({
        id: 'direct',
        type: 'line',
        source: 'direct',
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': cssColour(dark ? '--ink-3' : '--ink-2'),
          'line-width': 3,
          'line-dasharray': [1.5, 1.7],
        },
      })
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
      made.addLayer({
        id: 'route-edge',
        type: 'line',
        source: 'route',
        layout,
        paint: { 'line-color': cssColour('--map-land'), 'line-width': 8.5 },
      })
      made.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout,
        paint: { 'line-color': cssColour('--ink'), 'line-width': 4.5 },
      })
      for (const [end, point] of [
        ['from', path[0]],
        ['to', path.at(-1)!],
      ] as const) {
        const element = pinned('trip-pin')
        element.dataset.end = end
        new Marker({ element }).setLngLat(point).addTo(made)
      }
      setMap(made)
    })
    return () => {
      setMap(null)
      made.remove()
    }
  }, [path, dark])

  // the stops change with the limits: only they and the lines are redrawn, the map stays
  useEffect(() => {
    if (!map) return
    void (map.getSource('route') as GeoJSONSource).setData(drawn(stopPath ?? path))
    void (map.getSource('direct') as GeoJSONSource).setData(drawn(stopPath && path))
    const bounds = new LngLatBounds(path[0], path[0])
    for (const point of path) bounds.extend(point)
    for (const point of stopPath ?? []) bounds.extend(point)
    for (const { station } of best ? [best, ...others] : others) bounds.extend([station.lon, station.lat])
    const glide = framed.current === map && !still
    framed.current = map
    map.fitBounds(bounds, { ...FIT, animate: glide, linear: true, duration: 450 })
    const markers = others.map(({ station }) =>
      new Marker({ element: pinned('trip-dot') }).setLngLat([station.lon, station.lat]).addTo(map),
    )
    if (best)
      markers.push(
        new Marker({ element: pinned('trip-sign', fmtPrice(best.price)), anchor: 'bottom' })
          .setLngLat([best.station.lon, best.station.lat])
          .addTo(map),
      )
    return () => {
      for (const marker of markers) marker.remove()
    }
  }, [map, path, stopPath, best, others, still])

  return (
    // which drive the solid line is: the caption's small line is drawn like the direct drive on the map
    <figure className="trip-map" data-route={stopPath ? 'stop' : 'direct'}>
      <div
        className="trip-map-canvas"
        ref={box}
        role="img"
        aria-label={
          stopPath
            ? 'Carte du trajet par le meilleur arrêt, et du trajet direct en pointillé'
            : 'Carte du trajet direct et des arrêts'
        }
      />
      <figcaption>
        <p>
          <i aria-hidden />
          {children}
        </p>
      </figcaption>
    </figure>
  )
}
