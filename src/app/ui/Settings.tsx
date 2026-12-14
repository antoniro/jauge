// The settings sheet: the fill-up (fuel and litres, the same two as at the top of the screen), the car and what it
// consumes, how the detour counts, the search radius, the Costco card, the maps app for directions, the theme; at
// its foot, À propos.
import { FUEL_LABEL } from '../domain/format'
import type { CityHighway } from '../domain/fuel'
import { averageChosen, consumptionOf, switchedTo } from '../domain/fuel'
import type { Fuel } from '../domain/station'
import { FUELS } from '../domain/station'
import type { ChangeSettings, Settings as SettingsType } from '../state/settings'
import { clamp } from './clamp'
import { REPORT_PROBLEM, REPOSITORY, VERSION } from '../version'
import { useId, useState } from 'react'
import { IconCar, IconCarSmall, IconInfo, IconMinus, IconPlus, IconRight, IconSuv } from './icons'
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

/**
 * − 8,0 L/100 km +. With two numbers, each says which it is on its left ("Ville", "Autoroute"); the unit stays
 * beside every number, so none can be read as anything else.
 */
function ConsumptionStepper({
  value,
  what,
  onChange,
}: {
  value: number
  /** with two numbers: which one this is, and the same in a sentence for whoever does not see it */
  what?: { label: string; words: string }
  onChange: (n: number) => void
}) {
  const words = what?.words ?? 'moyenne'
  return (
    <div
      className="settings-stepper"
      data-named={what ? '' : undefined}
      role="group"
      aria-label={`Consommation ${words}`}
    >
      {what && <span className="settings-stepper-name">{what.label}</span>}
      <button
        onClick={() => onChange(stepped(value, -STEP))}
        disabled={value <= MIN_CONSUMPTION}
        aria-label={`Consomme moins${what ? ` ${what.words}` : ''}`}
      >
        <IconMinus />
      </button>
      <span aria-live="polite">
        <b>{oneDecimal.format(value)}</b> L/100&nbsp;km
      </span>
      <button
        onClick={() => onChange(stepped(value, STEP))}
        disabled={value >= MAX_CONSUMPTION}
        aria-label={`Consomme plus${what ? ` ${what.words}` : ''}`}
      >
        <IconPlus />
      </button>
    </div>
  )
}

/** "J'ai une carte Costco", an (i) that says why it matters, and the switch at the end of the row. */
function CostcoCard({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const [why, setWhy] = useState(false)
  const id = useId()
  return (
    <>
      <div className="toggle-row">
        {/* the words switch it too */}
        <label htmlFor={`${id}switch`}>J’ai une carte Costco</label>
        <button
          className="info-button"
          aria-label="Pourquoi ?"
          aria-expanded={why}
          aria-controls={`${id}note`}
          title={COSTCO_NOTE}
          onClick={() => setWhy((open) => !open)}
        >
          <IconInfo />
        </button>
        <button id={`${id}switch`} className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
          <i />
        </button>
      </div>
      <p id={`${id}note`} className="settings-note" hidden={!why}>
        {COSTCO_NOTE}
      </p>
    </>
  )
}
const COSTCO_NOTE = 'Les stations Costco sont réservées aux membres. Sans carte, Jauge ne les montre pas.'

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
      <p className="about-note">
        Carte{' '}
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        (
        <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
          © OpenMapTiles
        </a>
        ,{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
        ). Recherche d’adresses : Gouvernement du Québec (iCherche) et OpenStreetMap.
      </p>
      <p className="about-note">Version {VERSION}</p>
    </section>
  )
}

export function Settings({ settings, onChange, onFuel, onReplay }: Props) {
  const { consumption, consumptionMode: mode, consumptionSplit: split } = settings
  /** the numbers that count: the pair worked out from the average, or the average of the pair */
  const used = consumptionOf(settings)
  const car = CARS.find((c) => used.average <= c.upTo)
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
        {/* what the number is, then the two ways to give it, before the number itself */}
        <p className="settings-label">Consommation de carburant</p>
        <Segmented
          label="Consommation de carburant"
          value={mode}
          // each keeps its own numbers; the pair is filled in from the average the first time, within the steppers
          onChange={(how) => onChange(switchedTo(how, settings, inBounds))}
          options={[
            { value: 'average', label: 'Moyenne' },
            { value: 'split', label: 'Ville et autoroute' },
          ]}
        />
        {mode === 'split' && split ? (
          <>
            <ConsumptionStepper
              value={split.city}
              what={{ label: 'Ville', words: 'en ville' }}
              onChange={(city) => setSplit({ ...split, city })}
            />
            <ConsumptionStepper
              value={split.highway}
              what={{ label: 'Autoroute', words: 'sur l’autoroute' }}
              onChange={(highway) => setSplit({ ...split, highway })}
            />
            <p className="settings-note">Soit {oneDecimal.format(used.average)} L/100&nbsp;km en moyenne.</p>
          </>
        ) : (
          <>
            {/* the drawings set the average: they belong to it, not to the pair */}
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
            <ConsumptionStepper value={consumption} onChange={(n) => onChange({ consumption: n })} />
            <p className="settings-note">
              Soit {oneDecimal.format(used.city)} L/100&nbsp;km en ville et {oneDecimal.format(used.highway)}{' '}
              L/100&nbsp;km sur l’autoroute.
            </p>
          </>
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
        <h3>Stations</h3>
        <CostcoCard on={settings.costcoCard} onChange={(costcoCard) => onChange({ costcoCard })} />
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
