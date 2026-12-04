// The picture between the two views of the column: each card that has a row becomes a box that travels from where
// the card is to where its row is, the card's face fading out in it as the row's face fades in. The faces are
// copies, drawn in a layer of their own; the real cards and rows are hidden while it plays (styles/wide.css).
//
// It has to keep up with the frames on a slow laptop, whatever else the page is doing: everything is measured once,
// then every part of it only moves, grows and fades (transform and opacity), along the spring worked out in advance,
// so that the browser plays it on the graphics card without asking the page for anything until it ends.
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

export interface Spring {
  stiffness: number
  damping: number
  mass: number
}

/** A way from `from` to `to`: where it is at each 60th of a second, and how long it takes, in ms. */
export interface Path {
  at: number[]
  ms: number
}

/**
 * The way a spring goes from `from` to `to`, starting still, until it rests (within a thousandth of the way).
 * Worked out step by step, a millisecond at a time.
 */
export function springPath(from: number, to: number, { stiffness, damping, mass }: Spring): Path {
  const span = to - from
  let x = 0
  let speed = 0
  const at = [from]
  for (let ms = 1; ms <= 2000; ms++) {
    speed += ((stiffness * (1 - x) - damping * speed) / mass) * 0.001
    x += speed * 0.001
    if (ms % (1000 / 60) < 1) at.push(from + span * x)
    if (Math.abs(1 - x) < 0.001 && Math.abs(speed) < 0.01) break
  }
  at.push(to)
  return { at, ms: ((at.length - 1) * 1000) / 60 }
}

/** Where a path is after `ms`. */
export function along({ at, ms: total }: Path, ms: number) {
  const i = clamp((ms / total) * (at.length - 1), 0, at.length - 1)
  const below = Math.floor(i)
  return lerp(at[below], at[Math.min(below + 1, at.length - 1)], i - below)
}

/** Plays `frame(v)` along a path, on the graphics card: what it returns at each point becomes a keyframe. */
export function play(el: Element, path: Path, frame: (v: number) => Keyframe) {
  return el.animate(
    path.at.map(frame),
    // held at its last frame until the picture ends, for everything to give way to the real thing at once
    { duration: path.ms, easing: 'linear', fill: 'both' },
  )
}

/**
 * Sets the picture up in `layer` from the cards (`rail`) and the rows (`list`) as they are laid out now, each
 * scrolled to where it will be seen, and plays it along `path` (0 is the cards, 1 the list). Gives back what it
 * plays, to be stopped and taken away when it ends.
 */
export function viewMorph(rail: HTMLElement, list: HTMLElement, layer: HTMLElement, path: Path) {
  // first every measure, in one layout; then only writes
  const frame = layer.getBoundingClientRect()
  const inList = list.getBoundingClientRect()
  const pairs = []
  for (const slot of rail.querySelectorAll<HTMLElement>('[data-slot]')) {
    const card = slot.querySelector<HTMLElement>('.station-card')
    const row = list.querySelector<HTMLElement>(`[data-row="${CSS.escape(slot.dataset.slot!)}"] .list-row-wrap`)
    if (!card || !row) continue
    const from = card.getBoundingClientRect()
    const to = row.getBoundingClientRect()
    const cardSeen = from.bottom > 0 && from.top < innerHeight
    const rowSeen = to.bottom > inList.top + 8 && to.top < inList.bottom - 8
    if (!cardSeen && !rowSeen) continue
    pairs.push({ card, row, from, to, cardSeen, rowSeen, cardWidth: card.offsetWidth, cardHeight: card.offsetHeight })
  }
  // the rows that were never cards, and that show: they rise in once the cards are nearly rows
  const risers = [...list.querySelectorAll<HTMLElement>('.station-list > li:not(.has-card), .list-credit')].filter(
    (el) => {
      const r = el.getBoundingClientRect()
      return r.bottom > inList.top && r.top < inList.bottom
    },
  )

  const playing: Animation[] = []
  const add = (parent: Element, tag: string, className: string, style: Partial<CSSStyleDeclaration>) => {
    const el = document.createElement(tag)
    el.className = className
    Object.assign(el.style, style)
    parent.append(el)
    return el
  }
  for (const { card, row, from, to, cardSeen, rowSeen, cardWidth, cardHeight } of pairs) {
    const width = (v: number) => lerp(from.width, to.width, v)
    const height = (v: number) => Math.max(8, lerp(from.height, to.height, v))
    // the selected station's box stays lit and raised all the way; the others end flat on the list's floor
    const on = card.hasAttribute('data-on')
    const box = add(layer, 'div', 'morph-box', {})
    if (on) box.dataset.on = ''
    // The box changes shape: its shadow and its paper are drawn once, at the card's size and at the row's, and only
    // stretched to the size of the moment; the card's paper gives way to the row's (the floor's colour, a smaller
    // radius) on the way, the two together halfway so that nothing shows through
    const shade = add(box, 'i', 'morph-shade', {
      width: `${from.width}px`,
      height: `${from.height}px`,
      borderRadius: `${26 * (from.width / cardWidth)}px`,
    })
    const cardPaper = add(box, 'span', 'morph-paper', {
      width: `${from.width}px`,
      height: `${from.height}px`,
      borderRadius: `${26 * (from.width / cardWidth)}px`,
    })
    const rowPaper = add(box, 'span', 'morph-paper', {
      width: `${to.width}px`,
      height: `${to.height}px`,
      borderRadius: '20px',
    })
    if (!on) rowPaper.dataset.floor = ''
    // the card's face is cut where the box ends (its label, above the top edge, is not): by a window that slides up
    // as the box gets shorter, the face sliding down in it as much, so that it stays where it is
    const tallest = Math.max((cardHeight * Math.max(from.width, to.width)) / cardWidth, from.height, to.height)
    const cut = add(box, 'div', 'morph-cut', {
      width: `${Math.max(from.width, to.width) + 40}px`,
      height: `${tallest + 20}px`,
    })
    const cardFace = card.cloneNode(true) as HTMLElement
    cardFace.style.width = `${cardWidth}px`
    cut.append(cardFace)
    const rowFace = row.cloneNode(true) as HTMLElement
    rowFace.style.width = `${to.width}px`
    box.append(rowFace)

    const t = (v: number) => clamp(v, 0, 1)
    const stretch = (w: number, h: number) => (v: number) => ({
      transform: `scale(${width(v) / w}, ${height(v) / h})`,
    })
    playing.push(
      play(box, path, (v) => ({
        transform: `translate(${lerp(from.left, to.left, v) - frame.left}px, ${lerp(from.top, to.top, v) - frame.top}px)`,
        // a card on its way to a row out of view just goes; a row out of view has no card to come from
        opacity: !rowSeen ? 1 - t(v) : !cardSeen ? t(v) : 1,
      })),
      play(shade, path, (v) => ({ ...stretch(from.width, from.height)(v), opacity: on ? 1 - t(v) * 0.4 : 1 - t(v) })),
      play(cardPaper, path, (v) => ({ ...stretch(from.width, from.height)(v), opacity: clamp(2 - 2 * t(v), 0, 1) })),
      play(rowPaper, path, (v) => ({ ...stretch(to.width, to.height)(v), opacity: clamp(2 * t(v), 0, 1) })),
      play(cut, path, (v) => ({ transform: `translateY(${height(v) - tallest}px)` })),
      play(cardFace, path, (v) => ({
        transform: `translateY(${tallest - height(v)}px) scale(${width(v) / cardWidth})`,
        opacity: clamp(1 - t(v) / 0.5, 0, 1),
      })),
      play(rowFace, path, (v) => ({
        transform: `scale(${width(v) / to.width})`,
        opacity: clamp((t(v) - 0.16) / 0.44, 0, 1),
      })),
    )
  }
  for (const el of risers) {
    playing.push(
      play(el, path, (v) => {
        const k = clamp((v - 0.45) / 0.55, 0, 1)
        return { opacity: k, transform: `translateY(${(1 - k) * 22}px)` }
      }),
    )
  }
  return playing
}
