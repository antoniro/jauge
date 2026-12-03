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
  /** a bubble's size, once measured */
  size?: { width: number; height: number }
}

/** Writes another price on a bubble that stays where it is. */
export function repriceBubble(el: HTMLElement, fullName: string, price: number) {
  el.setAttribute('aria-label', `${fullName}, à partir de ${fmtPrice(price)} cents le litre. Zoomer`)
  el.querySelector('b')!.textContent = fmtPrice(price)
}

/** How long a marker takes to leave the map, in ms: styles/map.css fades it out in that time. */
const LEAVE_MS = 180
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The markers on their way out of each set: still on the map while they fade, no longer part of the set. */
const leavingOf = new WeakMap<Map<string, Tag>, Map<string, { tag: Tag; timer: number }>>()

/**
 * Makes the markers on the map match what is wanted, and says whether anything changed.
 *
 * A marker that is still wanted is left alone: it is the same element, so it moves with the map and nothing
 * blinks. A new one arrives with the class "entering" for a frame and one no longer wanted stays for a moment
 * with the class "leaving": the styles grow the first in and fade the second out. One that is wanted again
 * before it has left simply stays. With reduced motion they appear and go at once.
 *
 * A marker whose price changed is taken away and made again, unless `reprice` can write the new price on it.
 */
export function sync<T extends { price: number }>(
  tags: Map<string, Tag>,
  wanted: Map<string, T>,
  add: (item: T) => maplibregl.Marker,
  reprice?: (el: HTMLElement, item: T) => void,
): boolean {
  const animated = !reducedMotion()
  let leaving = leavingOf.get(tags)
  if (!leaving) leavingOf.set(tags, (leaving = new Map()))
  let changed = false

  for (const [key, tag] of tags) {
    const item = wanted.get(key)
    if (item?.price === tag.price) continue
    changed = true
    if (item && reprice) {
      reprice(tag.el, item)
      tag.price = item.price
      tag.size = undefined
      continue
    }
    tags.delete(key)
    // one marker at a time leaves under a name: an earlier one goes at once
    const earlier = leaving.get(key)
    if (earlier) {
      clearTimeout(earlier.timer)
      earlier.tag.marker.remove()
    }
    if (!animated) {
      tag.marker.remove()
      continue
    }
    tag.el.classList.add('leaving')
    const gone = leaving
    const timer = window.setTimeout(() => {
      tag.marker.remove()
      gone.delete(key)
    }, LEAVE_MS)
    leaving.set(key, { tag, timer })
  }

  const entering: HTMLElement[] = []
  for (const [key, item] of wanted) {
    if (tags.has(key)) continue
    changed = true
    const back = leaving.get(key)
    if (back && (back.tag.price === item.price || reprice)) {
      // on its way out, and wanted again: it stays
      clearTimeout(back.timer)
      leaving.delete(key)
      if (back.tag.price !== item.price) {
        reprice!(back.tag.el, item)
        back.tag.price = item.price
        back.tag.size = undefined
      }
      back.tag.el.classList.remove('leaving')
      tags.set(key, back.tag)
      continue
    }
    const marker = add(item)
    const el = marker.getElement()
    if (animated) {
      el.classList.add('entering')
      entering.push(el)
    }
    tags.set(key, { key, marker, el, price: item.price })
  }
  // one frame as "entering" (small and see-through), then the styles grow it to its place
  if (entering.length) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        for (const el of entering) el.classList.remove('entering')
      }),
    )
  }
  return changed
}
