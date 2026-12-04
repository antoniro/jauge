// Phone: the row of station cards above the list. The one in front sits in the middle of the screen, with the edge
// of the one before and of the one after peeking in on each side. Drag it sideways to change station.
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import type { MotionValue } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import type { RankingShown } from '../domain/looking'
import type { Settings } from '../state/settings'
import type { Actions } from '../state/useScreen'
import { clamp } from './clamp'
import { SPRING, STILL } from './motion'
import { StationCard } from './StationCard'

/** The rail has faded out once the list has risen this far, in px. */
const FADE_OVER = 140

interface Props {
  shown: RankingShown
  /** index of the card in front */
  front: number
  unfolded: boolean
  settings: Settings
  actions: Actions
  /** the list is open over the map */
  listOpen: boolean
  /** the list sheet's position: the rail rises with it and fades out */
  listY: MotionValue<number>
  closedY: number
  /** how wide each card is: it follows the screen's width (layout.ts) */
  cardWidth: number
  bottom: number
  /** how tall an unfolded card's details may grow, in px */
  moreMax: number
}

export function CardRail({
  shown,
  front,
  unfolded,
  settings,
  actions,
  listOpen,
  listY,
  closedY,
  cardWidth,
  bottom,
  moreMax,
}: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const { cards } = shown
  // from one card to the next: the cards touch, and the ones not in front are drawn smaller, which parts them
  const pitch = cardWidth
  const x = useMotionValue(0)
  const draggedAt = useRef(0)
  const slidBy = useRef(pitch)
  const frontId = cards[front]?.station.id
  const inFront = useRef(frontId)
  // before the screen is painted, so the card in front is never seen anywhere else
  useLayoutEffect(() => {
    // another card in front slides in; when the screen changes width (the phone is turned), the row just follows;
    // and when the same card is still in front but the others moved around it (road distances came in and the
    // ranking changed), the row follows it at once: the card being looked at does not move
    const resized = slidBy.current !== pitch
    const reordered = inFront.current === frontId
    slidBy.current = pitch
    inFront.current = frontId
    if (resized || reordered) {
      x.jump(-front * pitch)
      return
    }
    const sliding = animate(x, -front * pitch, spring)
    return () => sliding.stop()
  }, [x, front, frontId, pitch, spring])
  const y = useTransform(listY, (v) => v - closedY)
  const opacity = useTransform(listY, [closedY, closedY - FADE_OVER], [1, 0])
  return (
    <motion.div
      className="card-rail"
      data-unfolded={unfolded || undefined}
      style={{
        y,
        opacity,
        pointerEvents: listOpen ? 'none' : 'auto',
        bottom,
        ['--card-width' as string]: `${cardWidth}px`,
        ['--more-max' as string]: `${moreMax}px`,
      }}
      inert={listOpen}
    >
      <motion.div
        className="card-rail-track"
        style={{ x }}
        drag={unfolded ? false : 'x'}
        dragMomentum={false}
        dragElastic={0.12}
        dragConstraints={{ left: -(cards.length - 1) * pitch, right: 0 }}
        onDragEnd={(_, drag) => {
          draggedAt.current = performance.now()
          // a flick carries on to the next card
          const landed = clamp(Math.round((-x.get() - drag.velocity.x * 0.18) / pitch), 0, cards.length - 1)
          if (landed === front) animate(x, -landed * pitch, spring)
          else actions.select(cards[landed].station.id)
        }}
      >
        {cards.map((ranked, i) => (
          <StationCard
            key={ranked.station.id}
            ranked={ranked}
            front={i === front}
            unfolded={unfolded}
            settings={settings}
            shown={shown}
            actions={actions}
            draggedAt={draggedAt}
          />
        ))}
      </motion.div>
      <div className="page-dots" aria-hidden>
        {cards.map((ranked, i) => (
          <i
            key={ranked.station.id}
            data-on={i === front || undefined}
            data-best={ranked === shown.best || undefined}
          />
        ))}
      </div>
    </motion.div>
  )
}
