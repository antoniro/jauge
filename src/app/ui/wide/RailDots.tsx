// Beside the column's cards, a dot for each, one above the other: the phone's page dots, stood up. The selected card's
// dot is the long one, the best card's is orange, and the cards in view have brighter dots than the ones scrolled away:
// where the column is, at a glance. A click on a dot selects its card, and the column goes to it, as a click on the card
// does. The keyboard has the arrow keys for that: the dots are for the mouse, and left out for screen readers.
import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { RankingShown } from '../../domain/looking'

interface Props {
  ranking: RankingShown
  /** index of the selected card */
  front: number
  /** what scrolls the cards */
  rail: RefObject<HTMLElement | null>
  onStation: (id: string) => void
}

/** A card counts as in view once this much of it, in px, is between the head and the foot. */
const SEEN = 40

export function RailDots({ ranking, front, rail, onStation }: Props) {
  const { cards } = ranking
  const dots = useRef<HTMLDivElement>(null)
  const ids = cards.map((ranked) => ranked.station.id).join(' ')
  // which cards are in view: set by hand on their dots, so scrolling draws nothing again
  useEffect(() => {
    const root = rail.current
    const box = dots.current
    if (!root || !box) return
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.slot
          if (id)
            box.querySelector(`[data-dot="${CSS.escape(id)}"]`)?.toggleAttribute('data-seen', entry.isIntersecting)
        }
      },
      { root, rootMargin: `-${SEEN}px 0px` },
    )
    for (const slot of root.querySelectorAll('[data-slot]')) seen.observe(slot)
    return () => seen.disconnect()
  }, [rail, ids])
  if (cards.length < 2) return null
  return (
    <div ref={dots} className="rail-dots" aria-hidden>
      {cards.map((ranked, i) => (
        <button
          key={ranked.station.id}
          type="button"
          tabIndex={-1}
          data-dot={ranked.station.id}
          data-on={i === front || undefined}
          data-best={ranked === ranking.best || undefined}
          onClick={() => onStation(ranked.station.id)}
        >
          <i />
        </button>
      ))}
    </div>
  )
}
