// The fill volume: the stepper everybody knows from shopping carts, − 50 L +. The number rolls. The same one in the
// settings and in the menu under the fill-up chip.
import { clamp } from './clamp'
import { IconMinus, IconPlus } from './icons'
import { Odometer } from './Odometer'

const MIN_L = 10,
  MAX_L = 120,
  STEP_L = 5

interface Props {
  value: number
  onChange: (n: number) => void
}

export function LitresStepper({ value, onChange }: Props) {
  const set = (d: number) => {
    onChange(clamp(value + d, MIN_L, MAX_L))
  }
  return (
    <div className="settings-stepper" role="group" aria-label="Litres de ton plein">
      <button onClick={() => set(-STEP_L)} disabled={value <= MIN_L} aria-label={`${STEP_L} litres de moins`}>
        <IconMinus />
      </button>
      <span aria-live="polite" aria-label={`${value} litres`}>
        <b>
          <Odometer value={String(value)} settled />
        </b>
        L
      </span>
      <button onClick={() => set(STEP_L)} disabled={value >= MAX_L} aria-label={`${STEP_L} litres de plus`}>
        <IconPlus />
      </button>
    </div>
  )
}
