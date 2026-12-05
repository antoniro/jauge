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
}

interface Words {
  title: string
  body: string
  /** what the stop names, one per line, under the body */
  list?: string[]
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
          'et aussi ton appli d’itinéraire, le thème, et à propos de Jauge',
        ],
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
        fill: ['.wide-controls .fuel-chip'],
        settings: ['.wide-controls .settings-button'],
      }
    : {
        prices: ['.list-head'],
        reference: ['.card-rail .station-card[data-on][data-ref]', '.card-rail .station-card[data-on] .compare-row'],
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

/** Where the thing is on screen, within the window, with room around it. */
function boxOf(el: HTMLElement): Box {
  const own = el.getBoundingClientRect()
  // a card's label ("Ta référence") stands out over its top edge: it is lit with the card
  const label = el.querySelector('.card-label')?.getBoundingClientRect()
  const r = label
    ? {
        left: Math.min(own.left, label.left),
        top: Math.min(own.top, label.top),
        right: Math.max(own.right, label.right),
        bottom: Math.max(own.bottom, label.bottom),
        height: Math.max(own.bottom, label.bottom) - Math.min(own.top, label.top),
      }
    : own
  const left = Math.max(r.left - PAD, 4)
  const top = Math.max(r.top - PAD, 4)
  const right = Math.min(r.right + PAD, innerWidth - 4)
  const bottom = Math.min(r.bottom + PAD, innerHeight - 4)
  const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.height / 2) + PAD
  return { left, top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0), radius }
}

const same = (a: Box | null, b: Box) =>
  a != null &&
  Math.abs(a.left - b.left) < 0.5 &&
  Math.abs(a.top - b.top) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5

export function Tour({ tour, wide }: Props) {
  const still = useReducedMotion()
  const stop = tour.stops[tour.at]
  const last = tour.at === tour.stops.length - 1
  const [box, setBox] = useState<Box | null>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const [bubbleHeight, setBubbleHeight] = useState(0)
  /** the tour's actions as they are now, for what listens from outside React */
  const now = useRef(tour)
  useLayoutEffect(() => {
    now.current = tour
  })

  // the thing pointed at, followed while it moves (a card sliding into place, new prices, a window resized)
  useEffect(() => {
    let frame = 0
    let missingSince = performance.now()
    const look = () => {
      const el = targetOf(stop, wide)
      if (el) {
        missingSince = performance.now()
        const next = boxOf(el)
        setBox((before) => (same(before, next) ? before : next))
      } else if (performance.now() - missingSince > MISSING_MS) {
        now.current.next()
        return
      }
      frame = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [stop, wide])

  useLayoutEffect(() => {
    setBubbleHeight(bubble.current?.offsetHeight ?? 0)
  }, [stop, box?.width])

  useEffect(() => {
    go.current?.focus({ preventScroll: true })
  }, [stop])

  // Nothing under the tour answers the keyboard: Escape passes the tour, Tab stays in its words
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
  const glued = (text: string) => text.replace(/« /g, '«\u00a0').replace(/ ([»?:])/g, '\u00a0$1')
  const width = Math.min(340, innerWidth - 2 * EDGE)
  // the words under the light when they fit there, else over it, else at the bottom of the window
  let place = { left: (innerWidth - width) / 2, top: innerHeight - bubbleHeight - EDGE }
  if (box) {
    const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, EDGE), innerWidth - width - EDGE)
    const under = box.top + box.height + GAP
    const over = box.top - GAP - bubbleHeight
    if (under + bubbleHeight <= innerHeight - EDGE) place = { left, top: under }
    else if (over >= EDGE) place = { left, top: over }
    else place = { left, top: innerHeight - bubbleHeight - EDGE }
  }
  const move = still ? STILL : SPRING

  return (
    <motion.div
      className="tour"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: still ? 0 : 0.25 }}
    >
      <motion.div
        className="tour-light"
        aria-hidden
        initial={false}
        animate={
          box
            ? { left: box.left, top: box.top, width: box.width, height: box.height, borderRadius: box.radius }
            : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0, borderRadius: 0 }
        }
        transition={move}
      />
      <motion.div
        ref={bubble}
        key={stop}
        className="tour-words"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        style={{ width, visibility: bubbleHeight ? 'visible' : 'hidden' }}
        initial={{ opacity: 0, left: place.left, top: place.top + (still ? 0 : 8) }}
        animate={{ opacity: 1, left: place.left, top: place.top }}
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
        </div>
        <div className="tour-actions">
          {!last && (
            <button className="tour-skip" onClick={tour.skip}>
              Passer
            </button>
          )}
          <button ref={go} className="tour-next" onClick={tour.next}>
            {last ? 'Compris' : 'Suivant'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
