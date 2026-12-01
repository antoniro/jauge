import { motion } from 'motion/react'
import { useId } from 'react'
import { FUEL_LABEL } from '../domain/format'
import type { Fuel } from '../domain/station'
import { FUELS } from '../domain/station'

export function FuelSwitch({ fuel, onChange }: { fuel: Fuel; onChange: (fuel: Fuel) => void }) {
  const id = useId()
  return (
    <div className="fuel-switch" role="radiogroup" aria-label="Type de carburant">
      {FUELS.map((f) => (
        <button key={f} role="radio" aria-checked={fuel === f} className="fuel-option" onClick={() => onChange(f)}>
          {fuel === f && (
            <motion.span
              layoutId={id}
              className="fuel-thumb"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            />
          )}
          <span>{FUEL_LABEL[f]}</span>
        </button>
      ))}
    </div>
  )
}
