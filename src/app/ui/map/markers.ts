// The things we draw on the map ourselves, as HTML: price signs, and the bubbles that give an area's lowest price.
// Their look is in styles/map.css.
import type * as maplibregl from 'maplibre-gl'
import { fmtPrice } from '../../domain/format'
import type { Station } from '../../domain/station'

const button = (className: string, label: string, onClick: () => void) => {
  const el = document.createElement('button')
  el.className = className
  el.setAttribute('aria-label', label)
  el.onclick = (e) => {
    e.stopPropagation()
    onClick()
  }
  return el
}

/** A station's price: a solid sign for a station that has a card, a light tag ("quiet") for the others. */
export function priceSign(station: Station, price: number, quiet: boolean, onClick: () => void) {
  const label = `${station.brand ?? 'Station'}, ${fmtPrice(price)} cents le litre`
  const el = button(quiet ? 'price-sign quiet' : 'price-sign', label, onClick)
  const text = document.createElement('span')
  text.textContent = fmtPrice(price)
  el.append(text)
  return el
}

/** The lowest price of a town, a neighbourhood or a region, under its name. */
export function areaBubble(
  kind: 'town' | 'region',
  name: string,
  fullName: string,
  price: number,
  onClick: () => void,
) {
  const el = button(
    `area-bubble ${kind}`,
    `${fullName}, à partir de ${fmtPrice(price)} cents le litre. Zoomer`,
    onClick,
  )
  const inner = document.createElement('span')
  const nameEl = document.createElement('small')
  nameEl.textContent = name
  const priceEl = document.createElement('b')
  priceEl.textContent = fmtPrice(price)
  inner.append(nameEl, priceEl)
  el.append(inner)
  return el
}

/** One of our markers on the map. */
export interface Tag {
  key: string
  marker: maplibregl.Marker
  el: HTMLElement
  price: number
  /** a bubble's width, once measured */
  width?: number
}

/**
 * Makes the markers on the map match what is wanted: takes away those no longer wanted or whose price changed,
 * adds the missing ones. Says whether anything changed.
 */
export function sync<T extends { price: number }>(
  tags: Map<string, Tag>,
  wanted: Map<string, T>,
  add: (item: T) => maplibregl.Marker,
): boolean {
  let changed = false
  for (const [key, tag] of tags) {
    if (wanted.get(key)?.price === tag.price) continue
    tag.marker.remove()
    tags.delete(key)
    changed = true
  }
  for (const [key, item] of wanted) {
    if (tags.has(key)) continue
    const marker = add(item)
    tags.set(key, { key, marker, el: marker.getElement(), price: item.price })
    changed = true
  }
  return changed
}
