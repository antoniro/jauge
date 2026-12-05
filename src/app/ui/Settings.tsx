// The settings sheet: the fill-up (fuel and litres, the same two as at the top of the screen), the car and what it
// consumes, how the detour counts, the search radius, the maps app for directions, the theme; at its foot, À propos.
import { FUEL_LABEL } from '../domain/format'
import type { CityHighway } from '../domain/fuel'
import { averageChosen, consumptionOf, switchedTo } from '../domain/fuel'
import type { Fuel } from '../domain/station'
import { FUELS } from '../domain/station'
import type { ChangeSettings, Settings as SettingsType } from '../state/settings'
import { clamp } from './clamp'
import { REPORT_PROBLEM, REPOSITORY, VERSION } from '../version'
import { IconCar, IconCarSmall, IconMinus, IconPlus, IconRight, IconSuv } from './icons'
import { LitresStepper } from './LitresStepper'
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
const oneDecimal = new Intl.NumberFormat('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

interface Props {
  settings: SettingsType
  onChange: ChangeSettings
  /** the fuel changes more than a setting: the cards and the map follow */
  onFuel: (fuel: Fuel) => void
  /** "Revoir la visite": the settings close and the tour starts again over the screen */
  onReplay: () => void
}

const inBounds = (value: number) => clamp(value, MIN_CONSUMPTION, MAX_CONSUMPTION)
/** One more or one less step of consumption, on the half litre. */
const stepped = (value: number, by: number) => inBounds(Math.round((value + by) / STEP) * STEP)

/** − 8,0 L / 100 km +, with what the number is for after it when there are two ("en ville", "sur la route"). */
function ConsumptionStepper({
  value,
  what,
  onChange,
}: {
  value: number
  what?: string
  onChange: (n: number) => void
}) {
  return (
    <div className="settings-stepper" role="group" aria-label={what ? `Consommation ${what}` : 'Consommation moyenne'}>
      <button
        onClick={() => onChange(stepped(value, -STEP))}
        disabled={value <= MIN_CONSUMPTION}
        aria-label={`Consomme moins${what ? ` ${what}` : ''}`}
      >
        <IconMinus />
      </button>
      <span aria-live="polite">
        <b>{oneDecimal.format(value)}</b> L / 100 km{what && <>&nbsp;{what}</>}
      </span>
      <button
        onClick={() => onChange(stepped(value, STEP))}
        disabled={value >= MAX_CONSUMPTION}
        aria-label={`Consomme plus${what ? ` ${what}` : ''}`}
      >
        <IconPlus />
      </button>
    </div>
  )
}

/** Who made Jauge, where its code is, where to say something is wrong, and which version this is. */
function About({ onReplay }: { onReplay: () => void }) {
  return (
    <section className="about">
      <h3>À propos</h3>
      <p className="about-by">
        Conçu et développé par Anthony Gbegan{' '}
        <span className="about-handle">
          (
          <a href="https://github.com/antoniro" target="_blank" rel="noreferrer">
            antoniro
          </a>
          )
        </span>{' '}
        · Studio Letonna
      </p>
      <ul className="about-links">
        <li>
          <a href={REPOSITORY} target="_blank" rel="noreferrer">
            Code source sur GitHub
            <IconRight />
          </a>
        </li>
        <li>
          <a href={REPORT_PROBLEM} target="_blank" rel="noreferrer">
            Signaler un problème
            <IconRight />
          </a>
        </li>
        <li>
          <button onClick={onReplay}>
            Revoir la visite
            <IconRight />
          </button>
        </li>
      </ul>
      <p className="about-note">
        Un prix inexact{'\u00a0'}? Signale-le à la Régie avec «{'\u00a0'}Prix inexact{'\u00a0'}?{'\u00a0'}», dans les
        détails de la station.
      </p>
      <p className="about-note">Version {VERSION}</p>
    </section>
  )
}

export function Settings({ settings, onChange, onFuel, onReplay }: Props) {
  const { consumption, consumptionMode: mode, consumptionSplit: split } = settings
  const car = CARS.find((c) => consumptionOf(settings).average <= c.upTo)
  /** the town and highway pair the person set; the average keeps its own number */
  const setSplit = (pair: CityHighway) => onChange({ consumptionSplit: pair })
  return (
    <div className="settings">
      <h2>Réglages</h2>

      <section>
        <h3>Ton plein</h3>
        <Segmented
          label="Type de carburant"
          value={settings.fuel}
          onChange={onFuel}
          options={FUELS.map((f) => ({ value: f, label: FUEL_LABEL[f] }))}
        />
        <LitresStepper value={settings.fillLitres} onChange={(fillLitres) => onChange({ fillLitres })} />
      </section>

      <section>
        <h3>Ta voiture</h3>
        <div className="car-sizes" role="radiogroup" aria-label="Taille de ta voiture">
          {CARS.map((c) => (
            <button
              key={c.name}
              role="radio"
              aria-checked={c === car}
              aria-label={c.name}
              onClick={() => onChange(averageChosen(c.typical))}
            >
              <c.Icon />
            </button>
          ))}
        </div>
        {/* one average; or, for a car whose town and highway figures are far from the usual (a hybrid), both */}
        <Segmented
          label="Consommation"
          value={mode}
          // each keeps its own numbers; the pair is filled in from the average the first time, within the steppers
          onChange={(how) => onChange(switchedTo(how, settings, inBounds))}
          options={[
            { value: 'average', label: 'Moyenne' },
            { value: 'split', label: 'Ville et route' },
          ]}
        />
        {mode === 'split' && split ? (
          <>
            <ConsumptionStepper value={split.city} what="en ville" onChange={(city) => setSplit({ ...split, city })} />
            <ConsumptionStepper
              value={split.highway}
              what="sur la route"
              onChange={(highway) => setSplit({ ...split, highway })}
            />
          </>
        ) : (
          <ConsumptionStepper value={consumption} onChange={(n) => onChange({ consumption: n })} />
        )}
      </section>

      <section>
        {/* there and back for someone who goes to fill up and comes back; one way for someone on their way somewhere */}
        <h3>Détour</h3>
        <Segmented
          label="Détour compté"
          value={settings.detourCounted}
          onChange={(detourCounted) => onChange({ detourCounted })}
          options={[
            { value: 'roundTrip', label: 'Aller-retour' },
            { value: 'oneWay', label: 'Aller simple' },
          ]}
        />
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

      <About onReplay={onReplay} />
    </div>
  )
}
