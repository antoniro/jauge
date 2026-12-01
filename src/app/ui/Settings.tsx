// The settings sheet: the car and what it consumes, the search radius, the maps app for directions, the theme.
import type { ChangeSettings, Settings as SettingsType } from '../state/settings'
import { clamp } from './clamp'
import { IconCar, IconCarSmall, IconMinus, IconPlus, IconSuv } from './icons'
import { Segmented } from './Segmented'

/** Each vehicle stands for a range of consumption (up to `upTo`); tapping it sets a typical value of that range. */
const CARS = [
  { name: 'Petite voiture', upTo: 7, typical: 6.5, Icon: IconCarSmall },
  { name: 'Voiture moyenne', upTo: 9.5, typical: 8, Icon: IconCar },
  { name: 'VUS ou camion', upTo: Infinity, typical: 11, Icon: IconSuv },
]
const MIN_CONSUMPTION = 3
const MAX_CONSUMPTION = 20
const STEP = 0.5
const oneDecimal = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1 })

export function Settings({ settings, onChange }: { settings: SettingsType; onChange: ChangeSettings }) {
  const { consumption } = settings
  const car = CARS.find((c) => consumption <= c.upTo)
  const step = (by: number) => {
    const halves = Math.round((consumption + by) / STEP) * STEP
    onChange({ consumption: clamp(halves, MIN_CONSUMPTION, MAX_CONSUMPTION) })
  }
  return (
    <div className="settings">
      <h2>Réglages</h2>

      <section>
        <h3>Ta voiture</h3>
        <div className="car-sizes" role="radiogroup" aria-label="Taille de ta voiture">
          {CARS.map((c) => (
            <button
              key={c.name}
              role="radio"
              aria-checked={c === car}
              aria-label={c.name}
              onClick={() => onChange({ consumption: c.typical })}
            >
              <c.Icon />
            </button>
          ))}
        </div>
        <div className="consumption-stepper">
          <button onClick={() => step(-STEP)} disabled={consumption <= MIN_CONSUMPTION} aria-label="Consomme moins">
            <IconMinus />
          </button>
          <span aria-live="polite">
            <b>{oneDecimal.format(consumption)}</b> L / 100 km
          </span>
          <button onClick={() => step(STEP)} disabled={consumption >= MAX_CONSUMPTION} aria-label="Consomme plus">
            <IconPlus />
          </button>
        </div>
      </section>

      <section>
        <h3>Rayon de recherche</h3>
        <Segmented
          label="Rayon de recherche"
          value={settings.radiusKm ?? 0}
          onChange={(km) => onChange({ radiusKm: km || null })}
          options={[
            { value: 0, label: 'Auto' },
            { value: 5, label: '5 km' },
            { value: 10, label: '10 km' },
            { value: 25, label: '25 km' },
            { value: 50, label: '50 km' },
          ]}
        />
      </section>

      <section>
        <h3>Itinéraire</h3>
        <Segmented
          label="Application pour l’itinéraire"
          value={settings.routeApp}
          onChange={(routeApp) => onChange({ routeApp })}
          options={[
            { value: 'google', label: 'Google Maps' },
            { value: 'waze', label: 'Waze' },
            { value: 'apple', label: 'Plans' },
          ]}
        />
      </section>

      <section>
        <h3>Thème</h3>
        <Segmented
          label="Thème"
          value={settings.theme}
          onChange={(theme) => onChange({ theme })}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'light', label: 'Clair' },
            { value: 'dark', label: 'Sombre' },
          ]}
        />
      </section>
    </div>
  )
}
