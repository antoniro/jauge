import { AnimatePresence, animate, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { devicePosition } from '../data/position'
import { findTripPlaces, postalArea, type TripPlace } from '../data/tripPlaces'
import { directionsUrl, tripDirectionsUrl } from '../domain/directions'
import { FUEL_LABEL, fmtKm, fmtMoney, fmtPrice, signedCents } from '../domain/format'
import { placeMatchKey, townPartPlaces, type Town } from '../domain/places'
import { WORTH_MENTIONING_CENTS } from '../domain/ranking'
import { sameName, stationName, stationWhere, townOf, type Station } from '../domain/station'
import { tripStops } from '../domain/tripStops'
import { measureTrip, type Trip } from '../roads/trip'
import type { Settings } from '../state/settings'
import { BrandBadge } from './BrandBadge'
import { Odometer } from './Odometer'
import { StalePrice } from './StalePrice'
import { IconClose, IconDown, IconGo, IconLocate, IconSearch } from './icons'
import { TripMap } from './map/TripMap'
import { SPRING, STILL } from './motion'
import '../styles/trip.css'

interface Props {
  initial: TripPlace | null
  towns: Town[]
  stations: Station[]
  settings: Settings
  dark: boolean
  onClose: () => void
}

/**
 * Something that makes its room as it comes and gives it back as it goes, so that what stands under it slides
 * instead of jumping. It only ever sits under what the person is typing in or pressing, which therefore stays still.
 */
function Fold({ children }: { children: ReactNode }) {
  const present = useIsPresent()
  const spring = useReducedMotion() ? STILL : SPRING
  return (
    <motion.div
      className="trip-fold"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={spring}
      // on its way out it is no longer there to press
      inert={!present}
    >
      {children}
    </motion.div>
  )
}

function Endpoint({
  label,
  towns,
  value,
  onChange,
  origin = false,
}: {
  label: string
  towns: Town[]
  value: TripPlace | null
  onChange: (p: TripPlace | null) => void
  origin?: boolean
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<TripPlace[] | null>(null)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const parts = useMemo(() => townPartPlaces(towns), [towns])
  useEffect(() => () => request.current?.abort(), [])
  const choose = (point: TripPlace | null) => {
    request.current?.abort()
    setFound(null)
    setMessage('')
    setQuery('')
    onChange(point)
  }
  const search = async (position: boolean) => {
    request.current?.abort()
    const controller = (request.current = new AbortController())
    setMessage('Recherche…')
    setFound([])
    try {
      const results = position
        ? [{ ...(await devicePosition()), name: 'Ma position' }]
        : await findTripPlaces(query, controller.signal)
      if (controller.signal.aborted) return
      if (position) return choose(results[0])
      setFound(results)
      setMessage(results.length ? '' : 'Aucun résultat au Québec. Précise la ville ou la rue.')
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          typeof error === 'string'
            ? error
            : 'Recherche indisponible. Réessaie ou choisis une ville dans la liste locale.',
        )
    }
  }
  const trimmed = query.trim()
  // Suggest Quebec addresses, neighbourhoods and postal codes automatically after a brief pause in typing.
  useEffect(() => {
    if (value || trimmed.length < 3) return
    const timer = setTimeout(() => {
      request.current?.abort()
      const controller = (request.current = new AbortController())
      void findTripPlaces(trimmed, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) setFound(results)
        })
        .catch(() => {})
    }, 350)
    return () => clearTimeout(timer)
  }, [trimmed, value])
  const local = useMemo(() => {
    const wanted = placeMatchKey(trimmed)
    if (wanted.length < 2) return []
    const matches = [
      ...towns
        .filter((t) => placeMatchKey(t.name).includes(wanted))
        .map((t) => ({
          lat: t.lat,
          lon: t.lon,
          name: t.name + ', ' + t.region,
          exact: placeMatchKey(t.name) === wanted,
          starts: placeMatchKey(t.name).startsWith(wanted),
        })),
      ...parts
        .filter((p) => placeMatchKey(p.name).includes(wanted))
        .map((p) => ({
          lat: p.lat,
          lon: p.lon,
          name: p.parent ? p.name + ', ' + p.parent : p.name,
          exact: placeMatchKey(p.name) === wanted,
          starts: placeMatchKey(p.name).startsWith(wanted),
        })),
    ]
    matches.sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.starts) - Number(a.starts))
    return matches.slice(0, 4).map(({ lat, lon, name }) => ({ lat, lon, name }))
  }, [trimmed, towns, parts])
  const choices = useMemo(() => {
    if (!found?.length) return local
    const seen = new Set(local.map((p) => sameName(p.name)))
    return [...local, ...found.filter((p) => !seen.has(sameName(p.name)))].slice(0, 6)
  }, [local, found])
  return (
    <div className="trip-end" data-end={origin ? 'from' : 'to'}>
      {value ? (
        <button className="trip-place" onClick={() => choose(null)} aria-label={`${label} : ${value.name}. Modifier`}>
          <span>
            <small>{label}</small>
            <b>{value.name}</b>
          </span>
          <IconClose />
        </button>
      ) : (
        <form
          className="trip-field"
          onSubmit={(e) => {
            e.preventDefault()
            if (query.trim()) void search(false)
          }}
        >
          <span>
            <label htmlFor={id}>{label}</label>
            <input
              id={id}
              placeholder="Adresse, ville ou code postal"
              autoComplete="off"
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                request.current?.abort()
                setQuery(e.target.value)
                setFound(null)
                setMessage('')
              }}
            />
          </span>
          <button aria-label={`Rechercher : ${label}`} disabled={!query.trim()}>
            <IconSearch />
          </button>
        </form>
      )}
      {/* what is offered under the field comes and goes smoothly, and the other end follows */}
      <AnimatePresence initial={false}>
        {!value && origin && !query && (
          <Fold key="position">
            <button className="trip-choice" onClick={() => void search(true)}>
              <IconLocate />
              Ma position
            </button>
          </Fold>
        )}
        {!value &&
          choices.map((p) => (
            <Fold key={`place ${p.name}`}>
              <button className="trip-choice" onClick={() => choose(p)}>
                {p.name}
              </button>
            </Fold>
          ))}
        {!value && message && (
          <Fold key="message">
            <p className="trip-hint" role="status">
              {message}
            </p>
          </Fold>
        )}
        {!value && postalArea(query) && (
          <Fold key="hint">
            <small className="trip-hint">Le code postal situe le secteur seulement.</small>
          </Fold>
        )}
      </AnimatePresence>
    </div>
  )
}

/** "7 min et 5,3 km de plus": what a stop adds to the direct drive. A stop can add time and still shorten the road. */
function detourWords(minutes: number, extraKm: number) {
  const time = minutes < 1 ? 'moins de 1 min' : `${Math.round(minutes)} min`
  const km = fmtKm(Math.abs(extraKm))
  if (km === fmtKm(0)) return `${time} de plus`
  return extraKm < 0 ? `${time} de plus, ${km} km de moins` : `${time} et ${km} km de plus`
}

/** The minutes a stop adds, as a figure: "+4 min". */
const detourTime = (minutes: number) => (minutes < 1 ? '< 1 min' : `+${Math.round(minutes)} min`)

/** "+4 min · 3,8 km de moins": the same at a glance, for the best stop's card. */
function detourShort(minutes: number, extraKm: number) {
  const km = fmtKm(Math.abs(extraKm))
  return `${detourTime(minutes)}\u00a0· ${km === fmtKm(0) ? 'même distance' : `${km} km de ${extraKm < 0 ? 'moins' : 'plus'}`}`
}

/** How long the person stops typing before a limit they type is applied: a range is several keys long. */
const TYPING_PAUSE_MS = 350

const duration = (minutes: number) => {
  const whole = Math.round(minutes)
  return whole < 60 ? `${whole} min` : `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, '0')}`
}

export default function TripPlanner({ initial, towns, stations, settings, dark, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const [from, setFrom] = useState(initial)
  const [end, setEnd] = useState<TripPlace | null>(null)
  const [minutes, setMinutes] = useState('10')
  /** the range as typed, and the one the stops are picked with: it follows once the typing pauses */
  const [range, setRange] = useState('')
  const [appliedRange, setAppliedRange] = useState('')
  const rangeField = useRef<HTMLInputElement>(null)
  /** where the range field stood on the screen just before its limit changed the stops above it */
  const rangeFieldTop = useRef<number | null>(null)
  const [trip, setTrip] = useState<Trip | null>(null)
  /** back on the two ends while the stops found are kept, in case nothing is changed */
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  /** the sum behind the best stop's amount is unfolded */
  const [why, setWhy] = useState(false)
  const still = useReducedMotion()
  const spring = still ? STILL : SPRING
  /** how tall the sheet stood just before what it shows changed: the two ends for the answer, or an end chosen or let go */
  const heightBefore = useRef<number | null>(null)
  const keepHeight = () => {
    heightBefore.current = dialog.current!.offsetHeight
  }
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    // with a keyboard at hand, straight to the first end to fill in; on a phone that would raise its keyboard unasked
    if (matchMedia('(pointer: fine)').matches) el.querySelector<HTMLElement>('.trip-field input')?.focus()
    return () => {
      request.current?.abort()
      el.close()
    }
  }, [])
  function reset() {
    request.current?.abort()
    setBusy(false)
    setTrip(null)
    setError('')
  }
  async function plan() {
    if (!from || !end) return
    reset()
    setEditing(false)
    const controller = (request.current = new AbortController())
    setBusy(true)
    try {
      const measured = await measureTrip(
        from,
        end,
        stations,
        AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      )
      if (!controller.signal.aborted) {
        if (measured.direct.km < 0.01) setError('Choisis une destination différente du départ.')
        else {
          keepHeight()
          setTrip(measured)
        }
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof Error && e.message === 'trip-too-long'
            ? 'Trajet trop long. Essaie une destination plus proche.'
            : 'Trajet introuvable. Vérifie ta connexion et choisis deux endroits reliés par les routes du Québec.',
        )
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  const applyRange = (typed: string) => {
    rangeFieldTop.current = rangeField.current?.getBoundingClientRect().top ?? null
    setAppliedRange(typed)
  }
  useEffect(() => {
    if (range === appliedRange) return
    const timer = setTimeout(() => applyRange(range), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [range, appliedRange])
  // the stops above the field change its place in the sheet: it stays where the person is typing, and in view
  useLayoutEffect(() => {
    const field = rangeField.current
    const before = rangeFieldTop.current
    rangeFieldTop.current = null
    if (!field || before == null || document.activeElement !== field) return
    dialog.current!.scrollTop += field.getBoundingClientRect().top - before
    field.scrollIntoView({ block: 'nearest' })
  }, [appliedRange])
  const ranked = useMemo(
    () =>
      trip &&
      tripStops(trip, stations, settings, Number(minutes), appliedRange === '' ? Infinity : Number(appliedRange)),
    [trip, stations, settings, minutes, appliedRange],
  )
  const others = useMemo(() => ranked?.list.slice(1, 5) ?? [], [ranked])
  const best = ranked?.list[0]
  const reference = ranked?.reference.station
  const { fuel, fillLitres, routeApp } = settings
  /** the best stop saves only a few cents over the quickest one: said as such, with the minutes it takes */
  const small = Boolean(best && best.realCents < WORTH_MENTIONING_CENTS)
  /** the best stop is also the one every stop is compared to: there is no sum to show */
  const bestIsQuickest = Boolean(best && best.station.id === reference?.id)
  const slower = best && ranked ? Math.round(best.minutes - ranked.reference.minutes) : 0

  // the answer takes the place of the two ends once it is there: it is what the person came for
  const found = trip && from && end && !editing ? { trip, from, end } : null
  const answered = Boolean(found)
  /** an end is still to choose: the sheet stands at its full height, with room for what is offered under the field */
  const choosing = !from || !end
  useEffect(() => {
    dialog.current!.scrollTop = 0
    // whoever does not see the screen lands on the answer, or back on the first end to change
    if (answered) results.current?.focus({ preventScroll: true })
    else if (editing) dialog.current!.querySelector<HTMLElement>('.trip-place, .trip-field input')?.focus()
  }, [answered, editing])
  // the sheet springs from the height it had to the one its new content gives it, instead of snapping to it
  useLayoutEffect(() => {
    const el = dialog.current!
    const before = heightBefore.current
    heightBefore.current = null
    let after = el.offsetHeight
    // both ends chosen: what was offered under the last field is still folding away, and the sheet does not wait for it
    if (!answered && !choosing)
      for (const fold of el.querySelectorAll<HTMLElement>('.trip-fold[inert]')) after -= fold.offsetHeight
    if (before == null || before === after || still) return
    const moving = animate(el, { height: [before, after] }, SPRING)
    const settle = () => {
      el.style.height = ''
    }
    void moving.then(settle)
    return () => {
      moving.stop()
      settle()
    }
  }, [answered, choosing, still])
  /** each of the two views rises into place as it takes the other's */
  const arrive = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: spring }

  const limits = (
    <div className="trip-limits">
      <label>
        Détour maximal
        <span>
          <select value={minutes} onChange={(e) => setMinutes(e.target.value)}>
            {[2, 5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>
                {n} min
              </option>
            ))}
          </select>
          <IconDown />
        </span>
      </label>
      <label>
        Autonomie restante
        <span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            placeholder="Facultatif"
            ref={rangeField}
            value={range}
            onChange={(e) => setRange(e.target.value)}
            onBlur={() => range !== appliedRange && applyRange(range)}
          />
          <i>km</i>
        </span>
      </label>
    </div>
  )
  // short enough for one line on a phone; the link's name says the rest
  const goWords = routeApp === 'google' ? 'Ouvrir dans Google Maps' : 'Aller à la station'

  return (
    <dialog
      className="trip"
      ref={dialog}
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
      aria-labelledby="trip-title"
    >
      <header>
        <h2 id="trip-title">Sur mon trajet</h2>
        <button aria-label="Fermer" onClick={onClose}>
          <IconClose />
        </button>
      </header>
      {found ? (
        <motion.div key="results" className="trip-results" ref={results} tabIndex={-1} {...arrive}>
          <div className="trip-route">
            <p>
              <span data-end="from">
                <span className="unseen">Départ : </span>
                {found.from.name}
              </span>
              <span data-end="to">
                <span className="unseen">Destination : </span>
                {found.end.name}
              </span>
            </p>
            <button
              aria-label="Modifier le trajet"
              onClick={() => {
                keepHeight()
                setEditing(true)
              }}
            >
              Modifier
            </button>
          </div>
          {!best || !reference ? (
            <p className="trip-alert" role="status">
              Aucune station dans ces limites. {appliedRange !== '' && 'Vérifie ton autonomie. '}
              {minutes === '30' ? 'Modifie ton trajet.' : 'Augmente le détour maximal.'}
            </p>
          ) : (
            <article className="trip-best">
              <p className="trip-label">Meilleur arrêt</p>
              {/* read out when the stops arrive or the limits change them */}
              <p className="unseen" role="status">
                {stationName(best.station)}, {fmtPrice(best.price)} cents le litre.{' '}
                {bestIsQuickest
                  ? 'Rien de mieux sur ce trajet.'
                  : `${fmtMoney(best.realCents / 100)} $ de moins qu’à l’arrêt le plus rapide sur ton plein, détour compris.`}{' '}
                {detourWords(best.minutes, best.extraKm)} que le trajet direct.
              </p>
              <div className="trip-who">
                <BrandBadge brand={best.station.brand} />
                <div>
                  <h3>{stationName(best.station)}</h3>
                  <p>
                    Dans {fmtKm(best.km)} km{'\u00a0'}· {townOf(best.station) || stationWhere(best.station)}{' '}
                    <StalePrice station={best.station} fuel={fuel} />
                  </p>
                </div>
                <span className="price-pill">
                  {fmtPrice(best.price)}
                  <small>¢/L</small>
                </span>
              </div>
              {bestIsQuickest ? (
                <div className="trip-why">
                  <span className="trip-answer">
                    <b>Rien de mieux</b>
                    <span>sur ce trajet</span>
                  </span>
                  <span className="trip-detour">
                    {detourShort(best.minutes, best.extraKm)}
                    <em>Le plus rapide</em>
                  </span>
                </div>
              ) : (
                <>
                  {/* the answer at a glance; pressing it unfolds the sum behind it */}
                  <button className="trip-why" aria-expanded={why} onClick={() => setWhy(!why)}>
                    {small ? (
                      // a few cents: still the best fill-up, but not worth shouting, so the amount is neither green nor big
                      <span className="trip-answer" data-close>
                        <b>{signedCents(-best.realCents)} $</b>
                        <span>
                          <span>Petit gain</span>
                          <span>sur {fillLitres} L, détour compris</span>
                        </span>
                      </span>
                    ) : (
                      // what the person pays less, written as on a station's card: a minus, in green
                      <span className="trip-answer" data-gain>
                        <b>
                          <Odometer value={`${signedCents(-best.realCents)} $`} />
                        </b>
                        <span>
                          <span>sur ton plein de {fillLitres} L</span>
                          <span>détour compris</span>
                        </span>
                      </span>
                    )}
                    {/* what the stop adds to the direct drive, apart from the money, which is compared to another stop */}
                    <span className="trip-detour">
                      {detourShort(best.minutes, best.extraKm)}
                      <span className="trip-more">
                        <span>Détail</span>
                        <i>
                          <IconDown />
                        </i>
                      </span>
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {why && (
                      <Fold key="sum">
                        {/* where the amount comes from: two lines that add up to it, both against the quickest stop */}
                        <div className="trip-sum">
                          <p>
                            <b>Comparé à l’arrêt le plus rapide</b>
                            <span>
                              {stationName(reference)}, {stationWhere(reference)}
                              {slower >= 1 && `\u00a0· ${slower} min de moins`}
                            </span>
                          </p>
                          <dl>
                            <div>
                              <dt>
                                Prix à la pompe
                                <small>
                                  {fmtPrice(best.price)} au lieu de {fmtPrice(ranked.reference.price)} ¢/L
                                </small>
                              </dt>
                              <dd>{signedCents(-best.priceCents)} $</dd>
                            </div>
                            <div>
                              <dt>
                                Essence pour le détour
                                <small>
                                  {best.detourCents === 0
                                    ? 'autant que par l’arrêt le plus rapide'
                                    : `de ${best.detourCents > 0 ? 'plus' : 'moins'} que par l’arrêt le plus rapide`}
                                </small>
                              </dt>
                              <dd>{signedCents(best.detourCents)} $</dd>
                            </div>
                          </dl>
                        </div>
                      </Fold>
                    )}
                  </AnimatePresence>
                </>
              )}
              <a
                className="trip-action"
                href={
                  routeApp === 'google'
                    ? tripDirectionsUrl(found.from, best.station, found.end)
                    : directionsUrl(routeApp, best.station)
                }
                target="_blank"
                rel="noreferrer"
                aria-label={
                  routeApp === 'google'
                    ? `Ouvrir dans Google Maps le trajet avec arrêt chez ${stationName(best.station)}`
                    : undefined
                }
              >
                <IconGo />
                {goWords}
              </a>
            </article>
          )}
          <TripMap path={found.trip.path} stopPath={best?.path} best={best} others={others} dark={dark}>
            Trajet direct{'\u00a0'}· {fmtKm(found.trip.direct.km)} km{'\u00a0'}· ≈ {duration(found.trip.direct.minutes)}
          </TripMap>
          {limits}
          {best && reference && others.length > 0 && (
            <>
              <div className="trip-others-head">
                <h3>Autres arrêts</h3>
                {/* what the amounts under it are measured against, as for the best stop */}
                <p>Écart avec le plus rapide</p>
              </div>
              <ul className="trip-others">
                {others.map(({ station, km, minutes, price, realCents }) => {
                  const quickest = station.id === reference.id
                  const amount = fmtMoney(Math.abs(realCents) / 100)
                  return (
                    <li key={station.id}>
                      <a
                        href={
                          routeApp === 'google'
                            ? tripDirectionsUrl(found.from, station, found.end)
                            : directionsUrl(routeApp, station)
                        }
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${stationName(station)}, ${stationWhere(station)}, ${fmtPrice(price)} cents le litre, ${
                          quickest
                            ? 'l’arrêt le plus rapide'
                            : realCents === 0
                              ? 'même coût'
                              : `${amount} $ de ${realCents > 0 ? 'moins' : 'plus'}`
                        }, détour de ${minutes < 1 ? 'moins de 1 min' : `${Math.round(minutes)} min`}. ${goWords}`}
                      >
                        <BrandBadge brand={station.brand} size={32} />
                        <span>
                          <b>{stationName(station)}</b>
                          <small>
                            <span className="price-pill">{fmtPrice(price)}</span>
                            <span>
                              {detourTime(minutes)}
                              {'\u00a0'}· dans {fmtKm(km)} km
                            </span>
                            <StalePrice station={station} fuel={fuel} />
                          </small>
                        </span>
                        {quickest ? (
                          <em>Le plus rapide</em>
                        ) : realCents === 0 ? (
                          <strong data-same>Même coût</strong>
                        ) : (
                          <strong
                            data-gain={realCents >= WORTH_MENTIONING_CENTS || undefined}
                            data-neg={realCents <= -WORTH_MENTIONING_CENTS || undefined}
                          >
                            {signedCents(-realCents)} $
                          </strong>
                        )}
                        <i>
                          <IconGo />
                        </i>
                      </a>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </motion.div>
      ) : (
        // back from the answer it rises like it; when the sheet opens it is simply there
        <motion.div key="form" className="trip-form" {...arrive} initial={editing ? arrive.initial : false}>
          <p className="trip-intro">
            Le meilleur arrêt en chemin, pour un plein de {fillLitres} L de {FUEL_LABEL[fuel].toLowerCase()}.
          </p>
          <div className="trip-ends">
            <Endpoint
              label="Départ"
              towns={towns}
              value={from}
              origin
              onChange={(p) => {
                keepHeight()
                reset()
                setFrom(p)
              }}
            />
            <Endpoint
              label="Destination"
              towns={towns}
              value={end}
              onChange={(p) => {
                keepHeight()
                reset()
                setEnd(p)
              }}
            />
          </div>
          {limits}
          {trip ? (
            <button
              className="trip-action"
              onClick={() => {
                keepHeight()
                setEditing(false)
              }}
            >
              Voir les arrêts
            </button>
          ) : (
            <button className="trip-action" disabled={!from || !end || busy} aria-busy={busy} onClick={plan}>
              {busy ? 'Calcul du trajet…' : 'Trouver un arrêt'}
            </button>
          )}
          {error && (
            <p className="trip-alert" role="alert">
              {error}
            </p>
          )}
        </motion.div>
      )}
    </dialog>
  )
}
