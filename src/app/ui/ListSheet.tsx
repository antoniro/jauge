// Phone: the list of stations in a sheet under the cards. Closed, only its head shows (the count, the source, "Liste");
// dragged up or opened with the button, it covers the map up to the top controls.
import { animate, motion, useDragControls, useReducedMotion } from 'motion/react'
import type { MotionValue } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconList, IconMap } from './icons'
import { SPRING, STILL } from './motion'

const SOURCE = 'Prix déclarés par les stations à la Régie'
/** A flick faster than this (px/s) opens or closes the sheet wherever it was let go. */
const FLICK = 300

interface Props {
  /** how far down the sheet sits: 0 is open, closedY is closed (only the head shows) */
  y: MotionValue<number>
  height: number
  closedY: number
  open: boolean
  onOpen: (open: boolean) => void
  /** the embossed relief behind the head, as an image URL */
  relief: string
  count: ReactNode
  children: ReactNode
}

export function ListSheet({ y, height, closedY, open, onOpen, relief, count, children }: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const controls = useDragControls()
  const scroller = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  const target = open ? 0 : closedY
  useEffect(() => {
    const moving = animate(y, target, spring)
    return () => moving.stop()
  }, [y, target, spring])
  useEffect(() => {
    if (!open) scroller.current?.scrollTo({ top: 0 })
  }, [open])
  return (
    <motion.section
      className="list-sheet"
      data-open={open || undefined}
      aria-label="Liste des stations"
      style={{ y, height, ['--relief' as string]: `url(${relief})` }}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: closedY }}
      dragElastic={0.06}
      dragMomentum={false}
      onDragEnd={(_, drag) => {
        const speed = drag.velocity.y
        const wantOpen = speed < -FLICK ? true : speed > FLICK ? false : y.get() < closedY / 2
        if (wantOpen === open) animate(y, target, spring)
        else onOpen(wantOpen)
      }}
    >
      <div
        className="list-head"
        data-scrolled={(open && scrolled) || undefined}
        onPointerDown={(e) => controls.start(e)}
      >
        <span className="grab-handle" aria-hidden />
        <div className="list-head-row">
          <div className="list-count">
            <p>{count}</p>
            <p className="list-source">{SOURCE}</p>
          </div>
          <button className="list-toggle" onClick={() => onOpen(!open)} aria-expanded={open}>
            {open ? (
              <>
                <IconMap />
                Carte
              </>
            ) : (
              <>
                <IconList />
                Liste
              </>
            )}
          </button>
        </div>
      </div>

      <motion.div
        className="list-scroll"
        ref={scroller}
        layoutScroll
        style={{ overflowY: open ? 'auto' : 'hidden' }}
        inert={!open}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}
      >
        {children}
      </motion.div>
    </motion.section>
  )
}
