// Wide screens: the column keeps up with what was just done, by hand, frame by frame.
//   - the selected station comes into view, moved just enough;
//   - when its details open, its top edge stays where it is: the column scrolls only as far as it takes to show
//     them, in step with their unfolding; so does the strip a row of an overview unfolds when it is selected;
//   - when another station's details fold back above it, it stays under the mouse: what is above it moves.
import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { clamp } from '../clamp'

/** How long the column keeps up with details that open or close, in ms: a little longer than they take. */
const FOLLOW_MS = 340
/** How long the selected station takes to glide into view, in ms. */
const GLIDE_MS = 260

/**
 * How far down `el` stands in what scrolls (from the top of its content), by its laid out box: not moved by a scale
 * or a lean. A card's offsets are counted from its slot, which keeps room around it (styles/wide.css).
 */
export function topIn(scroller: HTMLElement, el: HTMLElement) {
  let top = 0
  for (let at: Element | null = el; at instanceof HTMLElement && at !== scroller; at = at.offsetParent)
    top += at.offsetTop
  return top
}

/** Puts what scrolls at `top`, at once. */
const put = (scroller: HTMLElement, top: number) => scroller.scrollTo({ top, behavior: 'instant' })

interface Following {
  /** what scrolls: the list, or the cards */
  box: RefObject<HTMLElement | null>
  /** finds the selected station in it */
  selector: string | null
  /** inside it, what its open details are laid out in: how tall they will be is known before they unfold */
  detailsSelector: string
  /** inside it, what unfolds as soon as it is the selected one (an overview's "Partir d'ici"), when something does */
  startSelector?: string
  activeId: string | null
  openId: string | null
  /** where the selected station stands among the others: when that changes, it is followed there */
  place: number
  /** how much of the box, at its top and at its bottom, is under something else */
  above: number
  below: number
  /** nothing moves by itself: the column is put where it ends */
  still: boolean
  /** not now: the two views are turning into each other (read when something changes, not a reason to look again) */
  paused: RefObject<boolean>
}

export function useFollow({
  box,
  selector,
  detailsSelector,
  startSelector,
  activeId,
  openId,
  place,
  above,
  below,
  still,
  paused,
}: Following) {
  const was = useRef({ openId, activeId, box: box.current })
  useLayoutEffect(() => {
    const before = was.current
    const scroller = box.current
    was.current = { openId, activeId, box: scroller }
    const el = selector ? scroller?.querySelector<HTMLElement>(selector) : null
    if (!scroller || !el || paused.current) return
    const opening = openId === activeId && before.openId !== openId
    const folding = before.openId != null && before.openId !== openId
    // what is about to unfold is already in the page, closed: its details, and the strip of a row just selected
    // (whatever of that strip already shows is counted in the row's height)
    const strip = startSelector && before.activeId !== activeId ? el.querySelector<HTMLElement>(startSelector) : null
    const details = opening ? el.querySelector<HTMLElement>(detailsSelector) : null
    const hidden = strip ? Math.max(0, strip.offsetHeight - (strip.parentElement?.offsetHeight ?? 0)) : 0
    const grows = still ? 0 : (details?.offsetHeight ?? 0) + hidden
    const height = el.offsetHeight
    const from = topIn(scroller, el) - scroller.scrollTop
    // where its top edge ends: where it is, unless its bottom would be out of view; never above what covers the top
    const to = Math.max(above, Math.min(from, scroller.clientHeight - below - height - grows))
    // another view was just put in the place of this one: it opens on the selected station
    if (still || before.box !== scroller) {
      put(scroller, topIn(scroller, el) - to)
      return
    }
    if (Math.abs(to - from) < 1 && !folding) return
    const started = performance.now()
    let frame = 0
    const stop = () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('wheel', stop)
      scroller.removeEventListener('pointerdown', stop)
    }
    const step = () => {
      const t = Math.min(1, (performance.now() - started) / (grows ? FOLLOW_MS : GLIDE_MS))
      // in step with the unfolding itself; with nothing unfolding, a short glide
      const done = grows ? clamp((el.offsetHeight - height) / grows, 0, 1) : 1 - (1 - t) ** 3
      const wanted = topIn(scroller, el) - (from + (to - from) * (t === 1 ? 1 : done))
      if (Math.abs(scroller.scrollTop - wanted) > 0.5) put(scroller, wanted)
      if (t < 1) frame = requestAnimationFrame(step)
      else stop()
    }
    // the wheel or a press takes the column back at once
    scroller.addEventListener('wheel', stop, { passive: true })
    scroller.addEventListener('pointerdown', stop)
    frame = requestAnimationFrame(step)
    return stop
  }, [box, selector, detailsSelector, startSelector, activeId, openId, place, above, below, still, paused])
}
