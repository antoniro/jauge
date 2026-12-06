// A station's card: who, the answer about it in large type, its price, what it is compared with, "Y aller".
// The card in front unfolds in place to show the details. On a phone the cards stand in a row that is swiped; on a
// wide screen they stand one above the other in the column of stations (`column`).
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode, RefObject } from 'react'
import type { RouteApp } from '../domain/directions'
import { directionsUrl } from '../domain/directions'
import { fmtDistance, fmtKm, fmtPrice, signedCents, stalePriceWords } from '../domain/format'
import type { RankingShown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import { referenceVerdict } from '../domain/ranking'
import type { Station } from '../domain/station'
import { stationName, stationWhere } from '../domain/station'
import type { Settings } from '../state/settings'
import { useStalePrice } from '../state/pricesAt'
import type { Actions } from '../state/useScreen'
import { BrandBadge } from './BrandBadge'
import { IconBack, IconCheckSmall, IconCloseSmall, IconDown, IconGo, IconPin, IconRight } from './icons'
import { FOLD_MS, SPRING, STILL } from './motion'
import { Odometer } from './Odometer'
import { StalePrice } from './StalePrice'
import { StationDetails } from './StationDetails'
import { useLinger } from './useLinger'

/** A tap that ends a drag of the rail is not a tap on the card. */
const DRAG_COOLDOWN_MS = 250
const NEVER_DRAGGED = { current: 0 }

/**
 * Wide screens: the card stands in the column of stations, whole and in view like every other card there. A click
 * on it only selects its station; its details open from its round chevron button.
 */
export interface InColumn {
  /** its place in the ranking, shown on its top edge when it carries no label */
  rank?: number
  /** this card was clicked, or one of its rows that leads to another station: that station becomes the selected one */
  onStation: (id: string) => void
  /** the chevron button of this card (or Enter on it): its details open, or close */
  onDetails: (id: string) => void
}

interface Props {
  ranked: Ranked
  /** in front: the selected card. The others are smaller and only come forward when tapped. */
  front: boolean
  /** the card in front shows its details */
  unfolded: boolean
  settings: Settings
  shown: RankingShown
  actions: Actions
  /** when the rail holding the card was last dragged; a card of the column never is */
  draggedAt?: RefObject<number>
  column?: InColumn
}

interface ComparisonProps {
  ranked: Ranked
  shown: RankingShown
  fillLitres: number
  /** a row that leads to another station was pressed */
  onStation: (id: string, e: React.MouseEvent) => void
  /** whether the keyboard reaches that row */
  tabIndex?: number
}

/**
 * What a station is compared with, as one row. On the reference: the better station when there is one, else why it
 * is the reference, or the station to look at next. A row that leads to another station ends with a chevron.
 */
export function Comparison({ ranked, shown, fillLitres, onStation, tabIndex = 0 }: ComparisonProps) {
  const { reference, referencePicked } = shown
  /** on the reference: the best fill-up, when it saves at least 1 cent */
  const elsewhere = ranked.isReference ? referenceVerdict(shown).station : null
  const goTo = (to: Ranked, label: string, className: string, children: ReactNode) => (
    <button className={className} tabIndex={tabIndex} aria-label={label} onClick={(e) => onStation(to.station.id, e)}>
      {children}
      <IconRight />
    </button>
  )
  if (!ranked.isReference) {
    return goTo(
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
  }
  if (elsewhere) {
    // what it saves is this card's real answer: set like the amount of any other card, and rolling like it
    const amount = signedCents(-elsewhere.realCents)
    return goTo(
      elsewhere,
      `Meilleure option : ${stationName(elsewhere.station)}, ${fmtPrice(elsewhere.price)} cents le litre, ${amount} $ sur ton plein de ${fillLitres} L. La voir`,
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
  }
  if (!referencePicked) {
    return (
      <p className="compare-row">
        <IconPin />
        <span>
          <b>La plus proche de toi</b>
        </span>
      </p>
    )
  }
  const next = shown.list.find((other) => !other.isReference)
  if (next) {
    // the proof that nothing is better: the next station, and what it would cost
    const amount = `${signedCents(-next.realCents)} $`
    return goTo(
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
  }
  return (
    <p className="compare-row">
      <IconCheckSmall />
      <span>
        <b>Seule station autour</b>
      </span>
    </p>
  )
}

interface GoProps {
  station: Station
  routeApp: RouteApp
  /** the main action of the best fill-up is in the accent colour; any other station's is quiet */
  quiet: boolean
  /** how far it is, written at the end of the button when that means something */
  distance?: { km: number; estimated: boolean }
  tabIndex?: number
  onClick?: (e: React.MouseEvent) => void
}

/** "Y aller": directions to the station in the person's maps app. The station's own badge says where it leads. */
export function GoButton({ station, routeApp, quiet, distance, tabIndex = 0, onClick }: GoProps) {
  /** far enough for a distance to mean something */
  const far = distance && distance.km >= 0.05 ? distance : null
  return (
    <a
      className={`go-button${quiet ? ' quiet' : ''}`}
      href={directionsUrl(routeApp, station)}
      target="_blank"
      rel="noreferrer"
      tabIndex={tabIndex}
      draggable={false}
      aria-label={`Y aller : ${stationName(station)}${far ? `, à ${far.estimated ? 'environ ' : ''}${fmtKm(far.km)} km` : ''}`}
      onClick={onClick}
    >
      <span>
        <IconGo />Y aller
        {/* the station itself, so the button is not read as leading to the row above it; the link's name says it */}
        <span aria-hidden>
          <BrandBadge brand={station.brand} size={22} />
        </span>
      </span>
      {far && <small>{fmtDistance(far.km, far.estimated)}</small>}
    </a>
  )
}

export function StationCard({
  ranked,
  front,
  unfolded,
  settings,
  shown,
  actions,
  draggedAt = NEVER_DRAGGED,
  column,
}: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const { station, isReference } = ranked
  const { referencePicked } = shown
  const isBest = ranked === shown.best
  const label = isReference ? 'Ta référence' : isBest ? 'Le meilleur plein' : null
  const open = front && unfolded
  /** in the column the details stay in the card while it folds back, even once another card is in front */
  const lingering = useLinger(column != null && open, FOLD_MS)
  /** on the reference: whether another station saves ≥ 50 ¢ ('better'), 1–49 ¢ ('close'), or nothing ('none') */
  const verdict = isReference ? referenceVerdict(shown) : null
  const justDragged = () => performance.now() - draggedAt.current < DRAG_COOLDOWN_MS
  const toggle = () => (column ? column.onDetails(station.id) : unfolded ? actions.fold() : actions.unfold())
  /** in the column every card is whole and in view: its controls answer on any card, not only on the one in front */
  const live = front || column != null
  /** A control inside a card that is not in front does nothing: the tap brings the card forward instead. */
  const inFront = (act: () => void) => (e: React.MouseEvent) => {
    if (!live || justDragged()) return
    e.stopPropagation()
    act()
  }
  const focusable = live ? 0 : -1
  /** a stale price: marked under the name, and said in the name row's own name, which hides the mark */
  const stale = useStalePrice(station, settings.fuel)
  const goToStation = column?.onStation ?? actions.select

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
  } else if (verdict?.kind === 'better') {
    // the amount belongs to the better station, so it goes in its row below, not here where it reads as this one's.
    // These words only lead to that row, so they are set smaller than an answer
    headline = (
      <div className="card-savings" data-verdict="better">
        <b>Il y a mieux</b>
        <p>autour</p>
      </div>
    )
  } else if (verdict?.kind === 'close') {
    // another station saves only 1–49 ¢: this one is still a good choice, and the row below shows how close it is
    headline = (
      <div className="card-savings" data-verdict="close">
        <b>Bon choix</b>
        <p className="verdict-words">
          <span>à quelques</span> <span>sous près</span>
        </p>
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

  return (
    <motion.article
      className="station-card"
      data-on={front || undefined}
      data-open={open || undefined}
      data-best={isBest || undefined}
      data-ref={isReference || undefined}
      data-column={column ? '' : undefined}
      // in the column a card is reached with the keyboard as one thing: Space selects it, Enter opens its details
      {...(column && {
        tabIndex: 0,
        'aria-current': front || undefined,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
          e.preventDefault()
          if (e.key === 'Enter') column.onDetails(station.id)
          else column.onStation(station.id)
        },
      })}
      animate={{ scale: front ? 1 : 0.94 }}
      transition={spring}
      onClick={(e) => {
        if (justDragged()) return
        // In the column a click anywhere on a card selects its station, and the map goes to it (again, when it is
        // selected already and the map was moved away); nothing opens or closes. Its open details are full of
        // things to click: a click beside them, in there, does nothing
        if (column) {
          if (!open || !(e.target as Element).closest('.card-more')) column.onStation(station.id)
          return
        }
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
      {!label && column?.rank != null && <p className="card-rank">{column.rank}</p>}
      {/* in the column the best card is the first one, in view: no need for a way back to it */}
      {front && !isBest && !column && (
        <button className="back-to-best" aria-label="Revenir au meilleur plein" onClick={inFront(actions.backToBest)}>
          <IconBack />
          Meilleur plein
        </button>
      )}
      <div
        className="card-head"
        // on a phone the whole name row unfolds the card; in the column only the chevron button does
        {...(!column && {
          role: 'button',
          tabIndex: focusable,
          'aria-expanded': open,
          'aria-label': `${stationName(station)}, ${stationWhere(station)}${stale == null ? '' : `. ${stalePriceWords(stale)}`}. ${open ? 'Replier' : 'Voir les détails'}`,
          onClick: inFront(toggle),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            toggle()
          },
        })}
      >
        <BrandBadge brand={station.brand} size={38} />
        <div>
          <h2>{stationName(station)}</h2>
          {/* a stale price is marked here, at the end of the line, as in a list row: the address gives way */}
          <div className="card-where-line">
            <p className="card-where">{stationWhere(station)}</p>
            <StalePrice station={station} fuel={settings.fuel} />
          </div>
        </div>
        {column ? (
          <button
            className="card-chevron"
            aria-expanded={open}
            aria-label={`${open ? 'Fermer les détails' : 'Voir les détails'} : ${stationName(station)}${stale == null ? '' : `. ${stalePriceWords(stale)}`}`}
            onClick={inFront(toggle)}
          >
            <IconDown />
          </button>
        ) : (
          <span className="card-chevron" aria-hidden>
            <IconDown />
          </span>
        )}
      </div>
      <div className="card-figures">
        {headline}
        <span className="price-pill card-price">
          <Odometer value={fmtPrice(ranked.price)} />
          <small>¢/L</small>
        </span>
      </div>
      <Comparison
        ranked={ranked}
        shown={shown}
        fillLitres={settings.fillLitres}
        tabIndex={focusable}
        onStation={(id, e) => inFront(() => goToStation(id))(e)}
      />
      <div className="card-more" inert={!open}>
        <div className="card-more-clip">
          {(column ? lingering : front) && (
            <div className="card-more-inner">
              <StationDetails fuel={settings.fuel} ranked={ranked} shown={shown} actions={actions} open={open} />
            </div>
          )}
        </div>
      </div>
      <GoButton
        station={station}
        routeApp={settings.routeApp}
        quiet={!isBest}
        distance={ranked}
        tabIndex={focusable}
        onClick={(e) => {
          // on a card that is not in front, or at the end of a drag, the tap is not for the link
          if (!live || justDragged()) e.preventDefault()
          // in the column the link is not a click on the card
          else if (column) e.stopPropagation()
        }}
      />
    </motion.article>
  )
}
