// The picture between the two views of the column: each card that has a row becomes a box that travels from where
// the card is to where its row is, the card's face fading out in it as the row's face fades in. The faces are
// copies, drawn in a layer of their own; the real cards and rows are hidden while it plays (styles/wide.css).
import { clamp } from '../clamp'

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** What the column shows: the view in use, whether its stations are ranked, whether a station's details are open. */
export interface ColumnState {
  view: 'none' | 'cards' | 'list'
  ranked: boolean
  detailsOpen: boolean
}

/**
 * Does the picture play between what the column showed and what it shows now? Only when the person switched a
 * ranking from its cards to its list, or back. Not when the stations arrive (nothing, then a list), nor between an
 * overview and a ranking: no card was on screen to turn into a row. Not either with details open: the card is
 * folding back, and a copy of it half open is a blank slab.
 */
export function morphs(was: ColumnState, now: Pick<ColumnState, 'view' | 'ranked'>) {
  if (!was.ranked || !now.ranked || was.detailsOpen) return false
  return (was.view === 'cards' && now.view === 'list') || (was.view === 'list' && now.view === 'cards')
}

/**
 * Sets the picture up in `layer` from the cards (`rail`) and the rows (`list`) as they are laid out now, each
 * scrolled to where it will be seen. Returns what draws it at `v`: 0 is the cards, 1 the list.
 */
export function viewMorph(rail: HTMLElement, list: HTMLElement, layer: HTMLElement) {
  const frame = layer.getBoundingClientRect()
  const inList = list.getBoundingClientRect()
  const boxes: ((v: number) => void)[] = []
  for (const slot of rail.querySelectorAll<HTMLElement>('[data-slot]')) {
    const card = slot.querySelector<HTMLElement>('.station-card')
    const row = list.querySelector<HTMLElement>(`[data-row="${CSS.escape(slot.dataset.slot!)}"] .list-row-wrap`)
    if (!card || !row) continue
    const from = card.getBoundingClientRect()
    const to = row.getBoundingClientRect()
    const cardSeen = from.bottom > 0 && from.top < innerHeight
    const rowSeen = to.bottom > inList.top + 8 && to.top < inList.bottom - 8
    if (!cardSeen && !rowSeen) continue
    const cardWidth = card.offsetWidth
    const cardHeight = card.offsetHeight

    const box = document.createElement('div')
    box.className = 'morph-box'
    const shade = document.createElement('i')
    const cardFace = card.cloneNode(true) as HTMLElement
    cardFace.style.width = `${cardWidth}px`
    const rowFace = row.cloneNode(true) as HTMLElement
    rowFace.style.width = `${to.width}px`
    // the selected station's box stays lit and raised all the way; the others end flat on the list's floor
    const on = card.hasAttribute('data-on')
    if (on) box.dataset.on = ''
    box.append(shade, cardFace, rowFace)
    layer.append(box)

    boxes.push((v) => {
      const t = clamp(v, 0, 1)
      const width = lerp(from.width, to.width, v)
      const height = Math.max(8, lerp(from.height, to.height, v))
      const grown = width / cardWidth
      box.style.transform = `translate(${lerp(from.left, to.left, v) - frame.left}px, ${lerp(from.top, to.top, v) - frame.top}px)`
      box.style.width = `${width}px`
      box.style.height = `${height}px`
      box.style.borderRadius = `${lerp(26 * (from.width / cardWidth), 20, t)}px`
      // a card on its way to a row out of view just goes; a row out of view has no card to come from
      box.style.opacity = String(!rowSeen ? 1 - t : !cardSeen ? t : 1)
      box.style.setProperty('--flat', String(t))
      shade.style.opacity = String(on ? 1 - t * 0.4 : 1 - t)
      cardFace.style.transform = `scale(${grown})`
      cardFace.style.opacity = String(clamp(1 - t / 0.5, 0, 1))
      // the card's face is cut where the box ends; its label, above the top edge, is not
      cardFace.style.clipPath = `inset(-20px -20px ${Math.max(0, cardHeight - height / grown)}px -20px)`
      rowFace.style.transform = `scale(${width / to.width})`
      rowFace.style.opacity = String(clamp((t - 0.16) / 0.44, 0, 1))
    })
  }
  return (v: number) => {
    for (const draw of boxes) draw(v)
    // the rows that were never cards rise in once the cards are nearly rows
    list.style.setProperty('--rows-in', String(clamp((v - 0.45) / 0.55, 0, 1)))
  }
}
