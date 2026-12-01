// Phone: the row of station cards above the list, one in front and the next one peeking in.
// Drag it sideways to change station.
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import type { MotionValue } from 'motion/react'
import { useEffect, useRef } from 'react'
import type { RankingShown } from '../domain/looking'
import type { Settings } from '../state/settings'
import type { Actions } from '../state/useScreen'
import { clamp } from './clamp'
import { PHONE } from './layout'
import { SPRING, STILL } from './motion'
import { StationCard } from './StationCard'

/** From one card to the next. */
const PITCH = PHONE.cardWidth + PHONE.cardGap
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
  bottom,
  moreMax,
}: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const { cards } = shown
  const x = useMotionValue(0)
  const draggedAt = useRef(0)
  useEffect(() => {
    const sliding = animate(x, -front * PITCH, spring)
    return () => sliding.stop()
  }, [x, front, spring])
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
        dragConstraints={{ left: -(cards.length - 1) * PITCH, right: 0 }}
        onDragEnd={(_, drag) => {
          draggedAt.current = performance.now()
          // a flick carries on to the next card
          const landed = clamp(Math.round((-x.get() - drag.velocity.x * 0.18) / PITCH), 0, cards.length - 1)
          if (landed === front) animate(x, -landed * PITCH, spring)
          else actions.select(cards[landed].ranked.station.id)
        }}
      >
        {cards.map((card, i) => (
          <StationCard
            key={card.ranked.station.id}
            card={card}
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
        {cards.map((card, i) => (
          <i
            key={card.ranked.station.id}
            data-on={i === front || undefined}
            data-best={card.ranked === shown.best || undefined}
          />
        ))}
      </div>
    </motion.div>
  )
}
