// The settings sheet: the car and what it consumes, the search radius, the maps app for directions, the theme.
import type { ChangeSettings, Settings as SettingsType } from '../state/settings'
import { clamp } from './clamp'
import { IconMinus, IconPlus } from './icons'
import { Segmented } from './Segmented'

const drawing = {
  width: 46,
  height: 26,
  viewBox: '0 0 46 26',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

/** Each drawing stands for a range of consumption (up to `upTo`); tapping it sets a typical value of that range. */
const CARS = [
  {
    name: 'Petite voiture',
    upTo: 7,
    typical: 6.5,
    path: 'M11 19H8.5v-5l3.5-1 3.5-5H26l4.5 5 5 1.2V19H34M17 19h11',
    wheels: [14, 31, 19, 3],
  },
  {
    name: 'Voiture moyenne',
    upTo: 9.5,
    typical: 8,
    path: 'M8 19H4.5v-4.5l5-1.5 4-5.5h14l5.5 5.5 8 1.5V19h-3M14.5 19h17',
    wheels: [11.2, 34.8, 19, 3.2],
  },
  {
    name: 'VUS ou camion',
    upTo: Infinity,
    typical: 11,
    path: 'M7.5 20H3.5V9c0-1.7 1.3-3 3-3h20.5l6 6 9 1.8V20h-3M15 20h16.5M23 6v6.5h10',
    wheels: [11.2, 35.2, 20, 3.7],
  },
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
          {CARS.map((c) => {
            const [front, rear, axle, radius] = c.wheels
            return (
              <button
                key={c.name}
                role="radio"
                aria-checked={c === car}
                aria-label={c.name}
                onClick={() => onChange({ consumption: c.typical })}
              >
                <svg {...drawing}>
                  <path d={c.path} />
                  <circle cx={front} cy={axle} r={radius} />
                  <circle cx={rear} cy={axle} r={radius} />
                </svg>
              </button>
            )
          })}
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
