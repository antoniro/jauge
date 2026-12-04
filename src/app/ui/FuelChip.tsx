// The fill-up as one chip beside the settings button, "Régulier | 50 L ▾": what you buy and how much of it.
// It opens a small menu under it holding the two controls themselves, the fuel switch and the litres stepper.
// Both act at once and nothing in the menu closes it: a tap anywhere else, the chip again or Escape does.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { FUEL_LABEL } from '../domain/format'
import type { Fuel } from '../domain/station'
import { FuelSwitch } from './FuelSwitch'
import { IconDown, IconPump } from './icons'
import { LitresStepper } from './LitresStepper'
import { STILL } from './motion'
import { Odometer } from './Odometer'

/**
 * The thumb has landed on the fuel picked before the app takes it: ranking every station again and redrawing the map
 * holds the screen for a moment, and that moment must not fall in the middle of the thumb's slide.
 */
const CHANGE_AFTER_MS = 210
const POP = { type: 'spring', stiffness: 520, damping: 34, mass: 0.8 } as const

interface Props {
  fuel: Fuel
  litres: number
  onFuel: (fuel: Fuel) => void
  onLitres: (litres: number) => void
  /** its menu opens: whatever else hangs from the controls beside it steps aside (a wide screen's settings) */
  onOpen?: () => void
}

export function FuelChip({ fuel, litres, onFuel, onLitres, onOpen }: Props) {
  const still = useReducedMotion()
  const [open, setOpen] = useState(false)
  /** what the chip and the menu show: the fuel just picked, a moment before the app has taken it */
  const [shown, setShown] = useState(fuel)
  const [taken, setTaken] = useState(fuel)
  if (fuel !== taken) {
    setTaken(fuel)
    setShown(fuel)
  }
  const root = useRef<HTMLDivElement>(null)
  const chip = useRef<HTMLButtonElement>(null)
  const timer = useRef(0)
  /** picked, and not given to the app yet */
  const owed = useRef<Fuel | null>(null)
  const app = useRef({ fuel, onFuel })
  useEffect(() => {
    app.current = { fuel, onFuel }
  })
  const give = () => {
    const picked = owed.current
    owed.current = null
    if (picked && picked !== app.current.fuel) app.current.onFuel(picked)
  }
  // gone before the moment came (the window turned wide): the fuel picked is not lost
  const leave = useRef(give)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      leave.current()
    },
    [],
  )
  // the menu opens with the keyboard on the fuel in use
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
    // Escape closes the menu alone: whatever is open under it stays. Heard on the way down, wherever the keyboard
    // is: a − or + that reached its limit is switched off and has let go of it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      chip.current?.focus({ preventScroll: true })
    }
    // the keyboard walked out of the menu: it closes behind it
    const onFocus = (e: FocusEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    addEventListener('keydown', onKey, true)
    addEventListener('focusin', onFocus)
    return () => {
      removeEventListener('keydown', onKey, true)
      removeEventListener('focusin', onFocus)
    }
  }, [open])

  /**
   * A touch anywhere else closes the menu as the finger lands, and does nothing more: the tap that this touch
   * becomes when the finger lifts is taken before anything hears it, so it does not also press the card or the map
   * that was under the finger. The tap after it goes through: the next press ends the wait, even when no tap came
   * of this one (with a mouse, a press on what closes under it is not a click).
   */
  const untaken = useRef(() => {})
  useEffect(() => () => untaken.current(), [])
  const away = () => {
    setOpen(false)
    untaken.current()
    const take = (e: Event) => {
      e.stopPropagation()
      e.preventDefault()
      untaken.current()
    }
    const giveUp = window.setTimeout(() => untaken.current(), 700)
    const nextPress = () => untaken.current()
    untaken.current = () => {
      removeEventListener('click', take, true)
      removeEventListener('pointerdown', nextPress, true)
      clearTimeout(giveUp)
      untaken.current = () => {}
    }
    addEventListener('click', take, true)
    addEventListener('pointerdown', nextPress, true)
  }
  const pick = (picked: Fuel) => {
    clearTimeout(timer.current)
    owed.current = picked
    setShown(picked)
    if (still) return give()
    timer.current = window.setTimeout(give, CHANGE_AFTER_MS)
  }
  const row = (i: number) => ({
    initial: still ? false : { opacity: 0, y: -8 },
    animate: { opacity: 1, y: 0 },
    transition: still ? STILL : { ...POP, delay: 0.04 + i * 0.05 },
  })

  // The chip changes size only with what it says, or opened: only then does it measure itself and what is in it.
  // Measuring on every drawing of the screen around it measured the whole page (motion measures every element with
  // a layout animation at once), in the middle of other motions
  const dependency = `${shown} ${litres} ${open}`

  return (
    <div ref={root} className="fuel-picker" data-open={open || undefined}>
      <motion.button
        ref={chip}
        layout
        layoutDependency={dependency}
        transition={still ? STILL : POP}
        style={{ borderRadius: 20 }}
        className="chip fuel-chip"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Ton plein : ${FUEL_LABEL[shown]}, ${litres} litres. Changer`}
        onClick={() => {
          if (!open) onOpen?.()
          setOpen(!open)
        }}
      >
        <motion.span layout="position" layoutDependency={dependency} className="chip-icon">
          <IconPump />
        </motion.span>
        <span className="fuel-chip-word">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={shown}
              layout="position"
              layoutDependency={dependency}
              initial={still ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              // the old word only fades, and fast: the chip is already changing width around it
              exit={{ opacity: 0, transition: { duration: still ? 0 : 0.08 } }}
              transition={still ? STILL : { ...POP, opacity: { duration: 0.12 } }}
            >
              {FUEL_LABEL[shown]}
            </motion.span>
          </AnimatePresence>
        </span>
        {/* the same thin line as between a distance and a town in the list */}
        <motion.i layout="position" layoutDependency={dependency} className="fuel-chip-rule" />
        <motion.span layout="position" layoutDependency={dependency} className="fuel-chip-litres">
          <b>
            <Odometer value={String(litres)} settled />
          </b>
          L
        </motion.span>
        <motion.span layout="position" layoutDependency={dependency} className="chip-arrow">
          <IconDown />
        </motion.span>
      </motion.button>
      {open && <div className="fuel-menu-away" onPointerDown={away} aria-hidden />}
      <AnimatePresence>
        {open && (
          <motion.div
            key="menu"
            className="fuel-menu"
            role="dialog"
            aria-label="Ton plein : carburant et litres"
            initial={still ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              still
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: -6, transition: { duration: 0.14, ease: 'easeIn' } }
            }
            transition={still ? STILL : { ...POP, opacity: { duration: 0.12 } }}
          >
            <motion.div {...row(0)}>
              <FuelSwitch fuel={shown} onChange={pick} />
            </motion.div>
            <motion.div {...row(1)}>
              <LitresStepper value={litres} onChange={onLitres} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
