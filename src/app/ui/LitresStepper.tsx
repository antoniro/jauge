// The fill volume: the stepper everybody knows from shopping carts, − 50 L +. The number rolls. The same one in the
// settings, in the menu under a phone's fill-up chip, and (`compact`) beside the fuel switch of a wide screen.
import { clamp } from './clamp'
import { IconMinus, IconMinusSmall, IconPlus, IconPlusSmall } from './icons'
import { Odometer } from './Odometer'

const MIN_L = 10,
  MAX_L = 120,
  STEP_L = 5

interface Props {
  value: number
  onChange: (n: number) => void
  compact?: boolean
}

export function LitresStepper({ value, onChange, compact }: Props) {
  const set = (d: number) => {
    onChange(clamp(value + d, MIN_L, MAX_L))
  }
  return (
    <div className="settings-stepper" data-compact={compact || undefined} role="group" aria-label="Litres de ton plein">
      <button onClick={() => set(-STEP_L)} disabled={value <= MIN_L} aria-label={`${STEP_L} litres de moins`}>
        {compact ? <IconMinusSmall /> : <IconMinus />}
      </button>
      <span aria-live="polite" aria-label={`${value} litres`}>
        <b>
          <Odometer value={String(value)} settled />
        </b>
        L
      </span>
      <button onClick={() => set(STEP_L)} disabled={value >= MAX_L} aria-label={`${STEP_L} litres de plus`}>
        {compact ? <IconPlusSmall /> : <IconPlus />}
      </button>
    </div>
  )
}
