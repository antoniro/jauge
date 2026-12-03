// The names of towns and neighbourhoods the base map writes. "Chercher ici" is named after the nearest one, and
// inside a big town the price bubbles take the names of its neighbourhoods.
import type * as maplibregl from 'maplibre-gl'
import type { PlaceLabel } from '../../domain/areas'

/** The kinds of place names that count. Islands, provinces and countries do not. */
const PLACE_KINDS = new Set(['city', 'town', 'village', 'hamlet', 'suburb', 'quarter', 'neighbourhood'])

export interface LabelLayer {
  id: string
  /** how see-through the base map draws it */
  opacity: maplibregl.DataDrivenPropertyValueSpecification<number>
}

/** The layers of the base map that write place names. */
export function placeLabelLayers(map: maplibregl.Map): LabelLayer[] {
  return map
    .getStyle()
    .layers.filter((layer) => layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'place')
    .map(({ id }) => ({
      id,
      opacity: (map.getPaintProperty(id, 'text-opacity') as LabelLayer['opacity'] | undefined) ?? 1,
    }))
}

/** Does this kind of place name a part of a town, and not a town? */
export const namesPartOfTown = (kind: string) => kind === 'suburb' || kind === 'quarter' || kind === 'neighbourhood'

/** A place name and where it is on screen, in px. */
interface ScreenLabel extends PlaceLabel {
  /** city, town, village, hamlet, suburb, quarter or neighbourhood */
  kind: string
  x: number
  y: number
}

/** The place names the map is showing right now. Known only once the map has finished drawing. */
export function labelsOnScreen(map: maplibregl.Map, layers: LabelLayer[]): ScreenLabel[] {
  if (!layers.length) return []
  const labels = new Map<string, ScreenLabel>()
  for (const feature of map.queryRenderedFeatures({ layers: layers.map((layer) => layer.id) })) {
    const { name, class: kind } = feature.properties
    if (!name || !PLACE_KINDS.has(kind) || feature.geometry.type !== 'Point') continue
    const [lon, lat] = feature.geometry.coordinates
    // the same name is drawn once per map tile it touches
    const key = `${name}:${lon.toFixed(2)}:${lat.toFixed(2)}`
    if (!labels.has(key)) labels.set(key, { key, name, kind, lon, lat, ...map.project([lon, lat]) })
  }
  return [...labels.values()]
}

/** The label closest to a point on screen, within `reach` px. */
export function nearestLabel(labels: ScreenLabel[], at: { x: number; y: number }, reach: number): ScreenLabel | null {
  let nearest: ScreenLabel | null = null
  let best = reach ** 2
  for (const label of labels) {
    const d = (label.x - at.x) ** 2 + (label.y - at.y) ** 2
    if (d < best) {
      best = d
      nearest = label
    }
  }
  return nearest
}
