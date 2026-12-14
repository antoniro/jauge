// The tour: the screen dimmed but for one thing on it, and a few words beside that thing. The only instruction text
// in the app (docs/design/behaviour.md, "The tour"). Which stops show is decided in state/tour.ts.
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Stop, Tour as TourState } from '../state/tour'
import { SPRING, STILL } from './motion'

interface Props {
  tour: TourState
  /** a computer: the column beside the map, and a click instead of a tap */
  wide: boolean
  /** "Ouvrir les réglages", at the end of a tour that ends on them */
  onOpenSettings: () => void
}

interface Words {
  title: string
  body: string
  /** what the stop names, one per line, under the body */
  list?: string[]
  /** a last sentence, under the list */
  after?: string
}

/** What each stop says. A computer has other words here and there: a click, the list on the left, "Partir d'ici". */
function wordsOf(stop: Stop, wide: boolean): Words {
  const tap = wide ? 'clique sur' : 'touche'
  switch (stop) {
    case 'prices':
      return {
        title: 'Choisis ta station de référence',
        body: wide
          ? 'Commence par choisir une station sur la carte ou dans la liste à gauche, puis « Partir d’ici ». Jauge l’utilisera comme référence et te dira s’il y a mieux autour.'
          : 'Commence par choisir une station sur la carte ou dans la liste ci-dessous. Jauge l’utilisera comme référence et te dira s’il y a mieux autour.',
      }
    case 'reference':
      return {
        title: 'Ta station de référence',
        body: `Jauge compare chaque station à ta référence dans un rayon donné (qui peut être modifié dans les réglages). Pour changer de référence, ouvre les détails d’une station et ${tap} le bouton « Ma référence ».`,
      }
    case 'trip':
      return {
        title: 'Changer d’endroit ou planifier un trajet',
        body: `Pour voir les prix ailleurs, ${tap} ce bouton. Tu y trouveras aussi « Sur mon trajet » : dis où tu vas, et Jauge trouve l’arrêt qui te fait vraiment économiser sur ta route, détour compris.`,
      }
    case 'fill':
      return {
        title: 'Ton plein',
        body: 'Choisis ton type de carburant, et combien de litres tu comptes mettre. Tes économies sont calculées à partir de ça.',
      }
    case 'settings':
      return {
        title: 'Tes réglages',
        body: 'Ici, tu peux changer les paramètres qui comptent dans le calcul :',
        list: [
          'la consommation moyenne de ta voiture',
          'le détour : aller-retour ou aller simple',
          'le rayon de recherche',
        ],
        after: 'Tu y trouveras aussi ta préférence d’appli d’itinéraire, le thème et la section « À propos ».',
      }
  }
}

/**
 * Where each stop points, first match on screen wins: on a computer, in the column's view in use. The reference is
 * the card in front when that card is the reference (its own last row is about another station), else that card's
 * "vs" row, which names it.
 */
function targetOf(stop: Stop, wide: boolean): HTMLElement | null {
  const listed = document.querySelector<HTMLElement>('.column')?.dataset.view === 'list'
  const selectors: Record<Stop, string[]> = wide
    ? {
        prices: ['.column-panel'],
        reference: listed
          ? ['.column-list .list-row[data-ref]']
          : ['.column-rail .station-card[data-on][data-ref]', '.column-rail .station-card[data-on] .compare-row'],
        trip: ['.wide-controls .place-chip'],
        fill: ['.wide-controls .fuel-chip'],
        settings: ['.wide-controls .settings-button'],
      }
    : {
        prices: ['.list-head'],
        reference: ['.card-rail .station-card[data-on][data-ref]', '.card-rail .station-card[data-on] .compare-row'],
        trip: ['.top-controls .place-chip'],
        fill: ['.top-controls .fuel-chip'],
        settings: ['.top-controls .settings-button'],
      }
  for (const selector of selectors[stop]) {
    const found = document.querySelector<HTMLElement>(selector)
    if (found && found.getClientRects().length > 0) return found
  }
  return null
}

interface Box {
  left: number
  top: number
  width: number
  height: number
  radius: number
}

/** Room around the thing pointed at, inside the light. */
const PAD = 6
/** Between the light and the words, and between the words and the window's edges. */
const GAP = 12
const EDGE = 16
/** A stop whose thing is not on screen this long is passed: the tour never points at nothing. */
const MISSING_MS = 1500

/** The part of the window the thing can be seen in: the list or the column that scrolls it, else the window. */
function clipOf(el: HTMLElement) {
  let at = el.parentElement
  while (at) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) {
      const r = at.getBoundingClientRect()
      return { top: Math.max(r.top, 0), bottom: Math.min(r.bottom, innerHeight) }
    }
    at = at.parentElement
  }
  return { top: 0, bottom: innerHeight }
}

/** Where the thing is, a card with its label ("Ta référence" stands out over its top edge). */
function rectOf(el: HTMLElement) {
  const own = el.getBoundingClientRect()
  const label = el.querySelector('.card-label')?.getBoundingClientRect()
  if (!label) return { left: own.left, top: own.top, right: own.right, bottom: own.bottom }
  return {
    left: Math.min(own.left, label.left),
    top: Math.min(own.top, label.top),
    right: Math.max(own.right, label.right),
    bottom: Math.max(own.bottom, label.bottom),
  }
}

/** Where the thing can be seen, with room around it; null when none of it can. */
function boxOf(el: HTMLElement): Box | null {
  const r = rectOf(el)
  const clip = clipOf(el)
  const left = Math.max(r.left - PAD, 4)
  const top = Math.max(r.top - PAD, clip.top, 4)
  const right = Math.min(r.right + PAD, innerWidth - 4)
  const bottom = Math.min(r.bottom + PAD, clip.bottom, innerHeight - 4)
  if (bottom - top < 8 || right - left < 8) return null
  const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, (r.bottom - r.top) / 2) + PAD
  return { left, top, width: right - left, height: bottom - top, radius }
}

/** Whether the whole thing is in view: else its list is scrolled to it, once. */
function wholeInView(el: HTMLElement) {
  const r = rectOf(el)
  const clip = clipOf(el)
  return r.top >= clip.top - 1 && r.bottom <= clip.bottom + 1
}

const same = (a: Box | null, b: Box) =>
  a != null &&
  Math.abs(a.left - b.left) < 0.5 &&
  Math.abs(a.top - b.top) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5

/**
 * Where the words go: under the light when they fit there, else over it, else beside it (a computer's column, as
 * tall as the window), else on the side with more room; always inside the window.
 */
function placeOf(box: Box, width: number, height: number) {
  const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, EDGE), innerWidth - width - EDGE)
  const under = box.top + box.height + GAP
  const over = box.top - GAP - height
  const lowest = Math.max(innerHeight - height - EDGE, EDGE)
  const within = (top: number) => Math.min(Math.max(top, EDGE), lowest)
  if (under + height <= innerHeight - EDGE) return { left, top: under }
  if (over >= EDGE) return { left, top: over }
  const beside = box.left + box.width + GAP
  if (beside + width <= innerWidth - EDGE) return { left: beside, top: within(box.top) }
  return { left, top: within(box.top > innerHeight - box.top - box.height ? over : under) }
}

/** Keys that are the browser's, not the page's: zoom, find, reload. */
const browserKey = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)

export function Tour({ tour, wide, onOpenSettings }: Props) {
  const still = useReducedMotion()
  const stop = tour.stops[tour.at]
  const last = tour.at === tour.stops.length - 1
  /** the light's place, for the stop it was measured for */
  const [lit, setLit] = useState<{ stop: Stop; box: Box } | null>(null)
  const box = lit?.stop === stop ? lit.box : null
  const bubble = useRef<HTMLDivElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const [bubbleHeight, setBubbleHeight] = useState(0)
  const [, setWindowSize] = useState(0)
  /** the tour's actions as they are now, for what listens from outside React */
  const now = useRef(tour)
  useLayoutEffect(() => {
    now.current = tour
  })

  // The thing pointed at, followed while it moves (a card sliding into place, new prices, a window resized). Measured
  // before the first paint of each stop, so that the light and the words never show the stop before.
  useLayoutEffect(() => {
    let frame = 0
    let missingSince = performance.now()
    /** the thing is brought into view once per stop, and again each time the window changes size */
    let scrolled = false
    let size = ''
    const look = () => {
      const el = targetOf(stop, wide)
      if (size !== `${innerWidth}x${innerHeight}`) {
        size = `${innerWidth}x${innerHeight}`
        scrolled = false
      }
      if (el && !scrolled && !wholeInView(el)) {
        scrolled = true
        el.scrollIntoView({ block: 'nearest' })
      }
      const next = el && boxOf(el)
      if (next) {
        missingSince = performance.now()
        setLit((before) => (before?.stop === stop && same(before.box, next) ? before : { stop, box: next }))
      } else if (performance.now() - missingSince > MISSING_MS) {
        now.current.next()
        return
      }
      frame = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [stop, wide])

  // the words' height, to place them: it changes with the stop, the window's width, the layout
  useLayoutEffect(() => {
    const el = bubble.current
    if (!el) return
    const measure = () => setBubbleHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [stop])

  useEffect(() => {
    const resized = () => setWindowSize((n) => n + 1)
    addEventListener('resize', resized)
    return () => removeEventListener('resize', resized)
  }, [])

  // the keyboard is in the words as soon as they show, and back where it was once the tour is over
  const shown = box != null && bubbleHeight > 0
  useEffect(() => {
    if (shown) go.current?.focus({ preventScroll: true })
  }, [stop, shown])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    return () => {
      // unless something else took it meanwhile (the settings opened from the last stop)
      if (document.activeElement === document.body || !document.activeElement) before?.focus({ preventScroll: true })
    }
  }, [])

  // Nothing under the tour answers the keyboard: Escape passes the tour, Tab stays in its words
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (browserKey(e)) return
      const inside = bubble.current?.contains(e.target as Node)
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        now.current.skip()
      } else if (e.key === 'Tab') {
        const buttons = [...(bubble.current?.querySelectorAll('button') ?? [])]
        if (buttons.length === 0) return
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
        e.preventDefault()
        e.stopPropagation()
        buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus()
      } else if (!inside) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [])

  const words = wordsOf(stop, wide)
  // French punctuation stays with its words: never « at the end of a line, or ? at the start of the next
  const glued = (text: string) => text.replace(/« /g, '« ').replace(/ ([»?:])/g, ' $1')
  const width = Math.min(340, innerWidth - 2 * EDGE)
  const place = box ? placeOf(box, width, bubbleHeight) : { left: (innerWidth - width) / 2, top: EDGE }
  const move = still ? STILL : SPRING
  /** the tour ends on the settings: they can be opened from there, to set the car at once */
  const endsOnSettings = last && stop === 'settings'

  return (
    <motion.div
      className="tour"
      // a click on the dimmed screen leaves the keyboard where it was, in the words
      onMouseDown={(e) => {
        if (!bubble.current?.contains(e.target as Node)) e.preventDefault()
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: still ? 0 : 0.25 }}
    >
      {/* there from the first thing measured, then gliding to the next: it stays put while the next is looked for */}
      {lit && (
        <motion.div
          className="tour-light"
          aria-hidden
          initial={false}
          animate={{
            left: lit.box.left,
            top: lit.box.top,
            width: lit.box.width,
            height: lit.box.height,
            borderRadius: lit.box.radius,
          }}
          transition={move}
        />
      )}
      <motion.div
        ref={bubble}
        key={stop}
        className="tour-words"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        // put in its place at once, then shown there (rising a little), once placed; unseen, its button can already
        // take the keyboard
        style={{
          width,
          maxHeight: innerHeight - 2 * EDGE,
          left: place.left,
          top: place.top,
          pointerEvents: shown ? undefined : 'none',
        }}
        initial={{ opacity: 0, y: still ? 0 : 8 }}
        animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: still ? 0 : 8 }}
        transition={still ? STILL : { ...SPRING, opacity: { duration: 0.2 } }}
      >
        {tour.stops.length > 1 && (
          <p className="tour-count">
            {tour.at + 1} / {tour.stops.length}
          </p>
        )}
        <h2 id="tour-title">{glued(words.title)}</h2>
        <div id="tour-body">
          <p>{glued(words.body)}</p>
          {words.list && (
            <ul>
              {words.list.map((line) => (
                <li key={line}>{glued(line)}</li>
              ))}
            </ul>
          )}
          {words.after && <p className="tour-after">{glued(words.after)}</p>}
        </div>
        <div className="tour-actions">
          {endsOnSettings ? (
            <>
              <button className="tour-skip" onClick={tour.next}>
                Plus tard
              </button>
              <button
                ref={go}
                className="tour-next"
                onClick={() => {
                  tour.next()
                  onOpenSettings()
                }}
              >
                Ouvrir les réglages
              </button>
            </>
          ) : (
            <>
              {!last && (
                <button className="tour-skip" onClick={tour.skip}>
                  Passer
                </button>
              )}
              <button ref={go} className="tour-next" onClick={tour.next}>
                {last ? 'Compris' : 'Suivant'}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
