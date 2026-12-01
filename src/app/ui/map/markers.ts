// The things we draw on the map ourselves, as HTML: price signs, and the bubbles that give an area's lowest price.
// Their look is in styles/map.css.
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
