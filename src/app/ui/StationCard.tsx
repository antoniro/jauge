// A station's card: who, the answer about it in large type, its price, what it is compared with, "Y aller".
// The card in front unfolds in place to show the details.
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode, RefObject } from 'react'
import { directionsUrl } from '../domain/directions'
import { fmtDistance, fmtKm, fmtPrice, signedCents } from '../domain/format'
import type { RankingShown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import { betterOption } from '../domain/ranking'
import { stationName, stationWhere } from '../domain/station'
import type { Settings } from '../state/settings'
import type { Actions } from '../state/useScreen'
import { BrandBadge } from './BrandBadge'
import { IconBack, IconCheckSmall, IconCloseSmall, IconDown, IconGo, IconPin, IconRight } from './icons'
import { SPRING, STILL } from './motion'
import { Odometer } from './Odometer'
import { StationDetails } from './StationDetails'

/** A tap that ends a drag of the rail is not a tap on the card. */
const DRAG_COOLDOWN_MS = 250
const NEVER_DRAGGED = { current: 0 }

interface Props {
  ranked: Ranked
  /** in front: the selected card. The others are smaller and only come forward when tapped. */
  front: boolean
  /** the card in front shows its details */
  unfolded: boolean
  settings: Settings
  shown: RankingShown
  actions: Actions
  /** when the rail holding the card was last dragged; a docked card never is */
  draggedAt?: RefObject<number>
}

export function StationCard({ ranked, front, unfolded, settings, shown, actions, draggedAt = NEVER_DRAGGED }: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const { station, isReference } = ranked
  const { reference, referencePicked } = shown
  const isBest = ranked === shown.best
  const label = isReference ? 'Ta référence' : isBest ? 'Le meilleur plein' : null
  const open = front && unfolded
  /** on the reference: the best fill-up, when going there instead is worth it */
  const elsewhere = isReference ? betterOption(shown) : null
  const justDragged = () => performance.now() - draggedAt.current < DRAG_COOLDOWN_MS
  const toggle = () => (unfolded ? actions.fold() : actions.unfold())
  /** A control inside a card that is not in front does nothing: the tap brings the card forward instead. */
  const inFront = (act: () => void) => (e: React.MouseEvent) => {
    if (!front || justDragged()) return
    e.stopPropagation()
    act()
  }
  const focusable = front ? 0 : -1
  /** far enough for a distance to mean something */
  const far = ranked.km >= 0.05
  /** A row that leads to another station's card: the chevron at its end says so. */
  const goTo = (to: Ranked, label: string, className: string, children: ReactNode) => (
    <button
      className={className}
      tabIndex={focusable}
      aria-label={label}
      onClick={inFront(() => actions.select(to.station.id))}
    >
      {children}
      <IconRight />
    </button>
  )

  // The answer in large type. On any station: how much less (−) or more (+) you pay for the whole fill-up; the
  // sign and colour give the direction. On the reference, which
  // saves nothing against itself: whether there is better elsewhere.
  let headline: ReactNode
  if (!isReference) {
    const saves = ranked.realCents > 0
    const loses = ranked.realCents < 0
    const amount = signedCents(-ranked.realCents)
    headline = (
      <div
        className="card-savings"
        data-gain={saves || undefined}
        data-neg={loses || undefined}
        data-long={amount.length > 5 || undefined}
      >
        <b>
          <Odometer value={`${amount} $`} />
        </b>
        {/* the card says how many litres the amount is for */}
        <p className="saving-words">
          <span>sur ton plein</span>
          <span>
            {/* "sur" takes the place of "de" on the narrowest phones, where the first line has no room */}
            <i>de</i>
            <i>sur</i> <Odometer value={String(settings.fillLitres)} /> L
          </span>
        </p>
      </div>
    )
  } else if (elsewhere) {
    // the amount belongs to the better station, so it goes in its row below, not here where it reads as this one's.
    // These words only lead to that row, so they are set smaller than an answer
    headline = (
      <div className="card-savings" data-verdict="better">
        <b>Il y a mieux</b>
        <p>autour</p>
      </div>
    )
  } else {
    headline = (
      <div className="card-savings" data-verdict="none">
        <b>Rien de mieux</b>
        <p>autour</p>
      </div>
    )
  }

  // What the station is compared with. On the reference: the better station when there is one, else why it is the
  // reference, or the station to look at next.
  const next = shown.list.find((other) => !other.isReference)
  let comparison: ReactNode
  if (!isReference) {
    comparison = goTo(
      reference,
      `Comparée à ta référence : ${stationName(reference.station)}, ${fmtPrice(reference.price)} cents le litre. La voir`,
      'compare-row',
      <>
        <i>vs</i>
        <BrandBadge brand={reference.station.brand} size={22} />
        <span>
          <b>{stationName(reference.station)}</b>
        </span>
        <em>{fmtPrice(reference.price)}</em>
      </>,
    )
  } else if (elsewhere) {
    // what it saves is this card's real answer: set like the amount of any other card, and rolling like it
    const amount = signedCents(-elsewhere.realCents)
    comparison = goTo(
      elsewhere,
      `Meilleure option : ${stationName(elsewhere.station)}, ${fmtPrice(elsewhere.price)} cents le litre, ${amount} $ sur ton plein de ${settings.fillLitres} L. La voir`,
      'compare-row better',
      <>
        <BrandBadge brand={elsewhere.station.brand} size={30} />
        <span>
          <b>{stationName(elsewhere.station)}</b>
          <em className="price-pill">
            {fmtPrice(elsewhere.price)}
            <small>¢/L</small>
          </em>
        </span>
        <strong>
          <Odometer value={`${amount} $`} />
        </strong>
      </>,
    )
  } else if (!referencePicked) {
    comparison = (
      <p className="compare-row">
        <IconPin />
        <span>
          <b>La plus proche de toi</b>
        </span>
      </p>
    )
  } else if (next) {
    // the proof that nothing is better: the next station, and what it would cost
    const amount = `${signedCents(-next.realCents)} $`
    comparison = goTo(
      next,
      `La station suivante : ${stationName(next.station)}, ${amount}. La voir`,
      'compare-row next',
      <>
        <BrandBadge brand={next.station.brand} size={22} />
        <span>
          <b>{stationName(next.station)}</b>
          <small>la suivante</small>
        </span>
        <em>{amount}</em>
      </>,
    )
  } else {
    comparison = (
      <p className="compare-row">
        <IconCheckSmall />
        <span>
          <b>Seule station autour</b>
        </span>
      </p>
    )
  }

  return (
    <motion.article
      className="station-card"
      data-on={front || undefined}
      data-open={open || undefined}
      data-best={isBest || undefined}
      data-ref={isReference || undefined}
      animate={{ scale: front ? 1 : 0.94 }}
      transition={spring}
      onClick={() => {
        if (justDragged()) return
        // a tap on the card in front, outside its controls, shows its station on the map again
        if (!front) actions.select(station.id)
        else if (!unfolded) actions.showOnMap()
      }}
    >
      {label && (
        <p className="card-label">
          {label}
          {isReference && referencePicked && (
            <button
              tabIndex={focusable}
              aria-label="Ne plus prendre cette station comme référence"
              onClick={inFront(actions.dropReference)}
            >
              <IconCloseSmall />
            </button>
          )}
        </p>
      )}
      {front && !isBest && (
        <button className="back-to-best" aria-label="Revenir au meilleur plein" onClick={inFront(actions.backToBest)}>
          <IconBack />
          Meilleur plein
        </button>
      )}
      <div
        className="card-head"
        role="button"
        tabIndex={focusable}
        aria-expanded={open}
        aria-label={`${stationName(station)}, ${stationWhere(station)}. ${open ? 'Replier' : 'Voir les détails'}`}
        onClick={inFront(toggle)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          toggle()
        }}
      >
        <BrandBadge brand={station.brand} size={38} />
        <div>
          <h2>{stationName(station)}</h2>
          <p className="card-where">{stationWhere(station)}</p>
        </div>
        <span className="card-chevron" aria-hidden>
          <IconDown />
        </span>
      </div>
      <div className="card-figures">
        {headline}
        <span className="price-pill card-price">
          <Odometer value={fmtPrice(ranked.price)} />
          <small>¢/L</small>
        </span>
      </div>
      {comparison}
      <div className="card-more" inert={!open}>
        <div className="card-more-clip">
          {front && (
            <div className="card-more-inner">
              <StationDetails fuel={settings.fuel} ranked={ranked} shown={shown} actions={actions} open={open} />
            </div>
          )}
        </div>
      </div>
      <a
        className={`go-button${isBest ? '' : ' quiet'}`}
        href={directionsUrl(settings.routeApp, station)}
        target="_blank"
        rel="noreferrer"
        tabIndex={focusable}
        draggable={false}
        aria-label={`Y aller : ${stationName(station)}${far ? `, à ${ranked.estimated ? 'environ ' : ''}${fmtKm(ranked.km)} km` : ''}`}
        onClick={(e) => {
          // on a card that is not in front, or at the end of a drag, the tap is not for the link
          if (!front || justDragged()) e.preventDefault()
        }}
      >
        <span>
          <IconGo />Y aller
          {/* this card's own station, so the button is not read as leading to the row above it; the link's name says it */}
          <span aria-hidden>
            <BrandBadge brand={station.brand} size={22} />
          </span>
        </span>
        {far && <small>{fmtDistance(ranked.km, ranked.estimated)}</small>}
      </a>
    </motion.article>
  )
}
