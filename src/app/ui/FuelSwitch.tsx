// The three fuels, one at a time: the one picked sits on a thumb that slides between them. In the panel of a wide
// screen, and on a phone in the menu under the fill-up chip.
import { motion, useReducedMotion } from 'motion/react'
import { useId } from 'react'
import { FUEL_LABEL } from '../domain/format'
import type { Fuel } from '../domain/station'
import { FUELS } from '../domain/station'
import { STILL } from './motion'

const THUMB = { type: 'spring', stiffness: 420, damping: 34 } as const

export function FuelSwitch({ fuel, onChange }: { fuel: Fuel; onChange: (fuel: Fuel) => void }) {
  const still = useReducedMotion()
  const id = useId()
  /** the arrow keys move the choice, as in any group of radio buttons */
  const onKeys = (e: React.KeyboardEvent) => {
    const step = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = FUELS[(FUELS.indexOf(fuel) + step + FUELS.length) % FUELS.length]
    onChange(next)
    const radios = e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
    radios[FUELS.indexOf(next)].focus({ preventScroll: true })
  }
  return (
    <div className="fuel-switch" role="radiogroup" aria-label="Type de carburant" onKeyDown={onKeys}>
      {FUELS.map((f) => (
        <button
          key={f}
          role="radio"
          aria-checked={fuel === f}
          tabIndex={fuel === f ? 0 : -1}
          className="fuel-option"
          onClick={() => onChange(f)}
        >
          {fuel === f && <motion.span layoutId={id} className="fuel-thumb" transition={still ? STILL : THUMB} />}
          <span>{FUEL_LABEL[f]}</span>
        </button>
      ))}
    </div>
  )
}
