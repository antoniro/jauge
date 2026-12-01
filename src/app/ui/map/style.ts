// The base map: free OpenFreeMap tiles, recoloured to our palette (DESIGN.md) so that the prices stand out.
import type * as maplibregl from 'maplibre-gl'

export const styleUrl = (dark: boolean) => `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`

/** The free dark style refers to a pattern image it does not ship: those layers are left out. */
export const withoutPatterns: maplibregl.TransformStyleFunction = (_previous, next) => ({
  ...next,
  layers: next.layers.filter((layer) => !(layer.type === 'fill' && layer.paint && 'fill-pattern' in layer.paint)),
})

export const cssColour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

export function recolour(map: maplibregl.Map, dark: boolean) {
  for (const { id, type } of map.getStyle().layers) {
    try {
      if (type === 'background') map.setPaintProperty(id, 'background-color', cssColour('--map-land'))
      else if (type === 'fill' && /water/.test(id)) map.setPaintProperty(id, 'fill-color', cssColour('--map-water'))
      else if (type === 'fill' && /park|wood|grass|landcover|landuse/.test(id)) {
        map.setPaintProperty(id, 'fill-opacity', dark ? 0.2 : 0.3)
      } else if (type === 'line' && /road|highway|street|bridge|tunnel/.test(id)) {
        map.setPaintProperty(id, 'line-color', cssColour('--map-road'))
      } else if (type === 'symbol' && /label|name|place/.test(id)) {
        map.setPaintProperty(id, 'text-color', cssColour('--ink-3'))
        map.setPaintProperty(id, 'text-halo-color', cssColour('--map-land'))
      } else if (type === 'raster') map.setLayoutProperty(id, 'visibility', 'none')
      if (/shield|poi|housenum/.test(id)) map.setLayoutProperty(id, 'visibility', 'none')
    } catch {
      // a layer without that property: leave it as it is
    }
  }
}

export interface LabelLayer {
  id: string
  opacity: number
}

/** The layers that write the names of towns and neighbourhoods. */
export function placeLabelLayers(map: maplibregl.Map): LabelLayer[] {
  return map
    .getStyle()
    .layers.filter((layer) => layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'place')
    .map(({ id }) => ({ id, opacity: (map.getPaintProperty(id, 'text-opacity') as number | undefined) ?? 1 }))
}
