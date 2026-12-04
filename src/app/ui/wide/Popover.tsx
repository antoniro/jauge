// Wide screens: what opens from a control hangs beside that control, over the map only: the place search under
// the place chip, the settings under their button, the price report beside "Prix inexact ?". None of them covers
// the column of stations, and the map does not move to make room for them. The keyboard goes into what opens, and
// back to what opened it when it closes.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode, RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { IconClose } from '../icons'
import { reportBottom } from '../layout'
import { STILL } from '../motion'

const POP = { type: 'spring', stiffness: 520, damping: 34, mass: 0.8 } as const
const LEAVE = { duration: 0.14, ease: 'easeIn' } as const

/**
 * The keyboard goes into the panel when it opens: to its field when it has one, else to the panel itself. When it
 * closes, it goes back to what opened it, unless the person has taken it somewhere else meanwhile.
 */
function useFocusInside(open: boolean, panel: RefObject<HTMLElement | null>, opener: () => HTMLElement | null) {
  const from = useRef(opener)
  useEffect(() => {
    from.current = opener
  })
  useEffect(() => {
    if (!open) return
    const el = panel.current
    const back = from.current()
    ;(el?.querySelector<HTMLElement>('input') ?? el)?.focus({ preventScroll: true })
    return () => {
      const at = document.activeElement
      if (!at || at === document.body || el?.contains(at)) back?.focus({ preventScroll: true })
    }
  }, [open, panel])
}

interface Props {
  open: boolean
  onClose: () => void
  label: string
  kind: 'place' | 'settings'
  /** what opened it: the keyboard goes back there */
  opener: () => HTMLElement | null
  /** a click anywhere else closes it */
  closesAway?: boolean
  children: ReactNode
}

/** A panel that hangs under its control and grows out of it. */
export function Popover({ open, onClose, label, kind, opener, closesAway = false, children }: Props) {
  const still = useReducedMotion()
  const panel = useRef<HTMLElement>(null)
  useFocusInside(open, panel, opener)
  return (
    <AnimatePresence>
      {open && closesAway && <div key="away" className="popover-away" onPointerDown={onClose} aria-hidden />}
      {open && (
        <motion.section
          key="panel"
          ref={panel}
          className={`popover popover-${kind}`}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={still ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6, transition: LEAVE }}
          transition={still ? STILL : { ...POP, opacity: { duration: 0.12 } }}
        >
          {/* one that a click anywhere else closes needs no button for it */}
          {!closesAway && (
            <button className="sheet-close" onClick={onClose} aria-label="Fermer">
              <IconClose />
            </button>
          )}
          <div className="popover-body">{children}</div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

interface ReportProps {
  open: boolean
  onClose: () => void
  /** the "Prix inexact ?" button that opened it, in the column */
  opener: () => HTMLElement | null
  children: ReactNode
}

/** The price report: a small panel beside the column, level with the button that opened it. */
export function ReportPopover({ open, onClose, opener, children }: ReportProps) {
  const still = useReducedMotion()
  const panel = useRef<HTMLElement>(null)
  const from = useRef(opener)
  useEffect(() => {
    from.current = opener
  })
  // level with its button, and whole in the window. Placed once, as it opens: it does not follow the column if
  // that is scrolled under it
  useLayoutEffect(() => {
    const button = open ? from.current() : null
    if (!button || !panel.current) return
    // as tall as it is, not as it shows while it grows in
    const { offsetHeight } = panel.current
    panel.current.style.bottom = `${reportBottom(button.getBoundingClientRect().bottom, offsetHeight, innerHeight)}px`
  }, [open])
  useFocusInside(open, panel, opener)
  return (
    <AnimatePresence>
      {open && <div key="away" className="popover-away" onPointerDown={onClose} aria-hidden />}
      {open && (
        <motion.section
          key="panel"
          ref={panel}
          className="popover popover-report"
          role="dialog"
          aria-label="Signaler un prix inexact"
          tabIndex={-1}
          initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.9, x: -14 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={still ? { opacity: 0 } : { opacity: 0, scale: 0.96, transition: LEAVE }}
          transition={still ? STILL : POP}
        >
          <button className="sheet-close" onClick={onClose} aria-label="Fermer">
            <IconClose />
          </button>
          <div className="popover-body">{children}</div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
