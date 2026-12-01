// The global controls: where the person is looking, settings, the fuel and the litres.
import type { Fuel } from '../domain/station'
import { FuelSwitch } from './FuelSwitch'
import { IconDown, IconGear, IconLocate, IconPinMark } from './icons'
import { LitresStepper } from './LitresStepper'

/** What the global controls show and change, the same on a phone and on a wide screen. */
export interface Controls {
  placeName: string
  /** looking around the person's own position, not a place chosen by hand */
  atPosition: boolean
  locating: boolean
  fuel: Fuel
  fillLitres: number
  onFuel: (fuel: Fuel) => void
  onLitres: (litres: number) => void
  onPlace: () => void
  onSettings: () => void
}

/** Where the person is looking; opens the place search. */
export function PlaceChip({ placeName, atPosition, locating, onPlace }: Controls) {
  return (
    <button
      className="place-chip"
      onClick={onPlace}
      aria-label={`Tu regardes autour de : ${placeName}. Changer d’endroit`}
    >
      <span className={locating ? 'spinning' : ''}>{atPosition ? <IconLocate /> : <IconPinMark />}</span>
      <span>{placeName}</span>
      <IconDown />
    </button>
  )
}

export function SettingsButton({ onSettings }: Controls) {
  return (
    <button className="settings-button" onClick={onSettings} aria-label="Réglages">
      <IconGear />
    </button>
  )
}

/** Phone: where and settings on the left, fuel and litres on the right, over the map. */
export function TopControls(controls: Controls) {
  return (
    <header className="top-controls">
      <div className="place-controls">
        <PlaceChip {...controls} />
        <SettingsButton {...controls} />
      </div>
      <div className="fill-controls">
        <FuelSwitch fuel={controls.fuel} onChange={controls.onFuel} />
        <LitresStepper value={controls.fillLitres} onChange={controls.onLitres} />
      </div>
    </header>
  )
}
