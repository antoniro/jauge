// The global controls: where the person is looking, the fill-up (fuel and litres), and the settings.
import type { Fuel } from '../domain/station'
import { FuelChip } from './FuelChip'
import { IconDown, IconGear, IconLocate, IconPinMark } from './icons'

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
      className="chip place-chip"
      onClick={onPlace}
      aria-label={`Tu regardes autour de : ${placeName}. Changer d’endroit`}
    >
      <span className={locating ? 'chip-icon spinning' : 'chip-icon'}>
        {atPosition ? <IconLocate /> : <IconPinMark />}
      </span>
      <span>{placeName}</span>
      <span className="chip-arrow">
        <IconDown />
      </span>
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

/** Phone: one row over the map. Where on the left; the fill-up and the settings on the right. */
export function TopControls(controls: Controls) {
  return (
    <header className="top-controls">
      <PlaceChip {...controls} />
      <div className="top-controls-end">
        <FuelChip
          fuel={controls.fuel}
          litres={controls.fillLitres}
          onFuel={controls.onFuel}
          onLitres={controls.onLitres}
        />
        <SettingsButton {...controls} />
      </div>
    </header>
  )
}
