// The stations as list rows: ranked by real savings, or in the overview of a place simply by posted price.
// What a row says (`RankedRow`, `OverviewRow`) is the same on a phone and on a wide screen. This file lays the rows
// out for the phone's list sheet, where a tap on a row picks its station; the column of a wide screen has its own
// (wide/ColumnList), where a click only selects it.
import { motion, useReducedMotion } from 'motion/react'
import { fmtDistance, fmtPrice, stalePriceWords, signedCents } from '../domain/format'
import type { RankingShown, Shown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import type { Fuel, Station } from '../domain/station'
import { useStalePrice } from '../state/pricesAt'
import { stationName, stationWhere, townOf } from '../domain/station'
import { BrandBadge } from './BrandBadge'
import { clamp } from './clamp'
import { SPRING, STILL } from './motion'
import { Odometer } from './Odometer'
import { StalePrice } from './StalePrice'
import { LIVE_ROWS, rankedRowName } from './rows'

interface Props {
  fuel: Fuel
  shown: Shown
  /** the station whose card is in front */
  selectedId: string | undefined
  onPick: (id: string) => void
  onUnfold: () => void
}

/** "23 stations à moins de 10 km", or in an overview "23 stations autour de Brossard". */
export function StationCount({ shown }: { shown: Shown }) {
  if (shown.kind === 'nothing') return null
  const count = shown.kind === 'overview' ? shown.stations.length : shown.list.length
  return (
    <>
      <b>
        {count} {count > 1 ? 'stations' : 'station'}
      </b>{' '}
      <span>{shown.kind === 'overview' ? `autour de ${shown.place.name}` : `à moins de ${shown.radiusKm} km`}</span>
    </>
  )
}

/**
 * What the row of a ranked station says: its rank, who, how far and where, its price; then a bar and the amount.
 * A station outside the ranking (the column's selected station, past the area compared) has no rank: `null`.
 */
export function RankedRow({
  ranked,
  rank,
  shown,
  fuel,
}: {
  ranked: Ranked
  rank: number | null
  shown: RankingShown
  fuel: Fuel
}) {
  const { station, isReference } = ranked
  const amount = `${signedCents(-ranked.realCents)} $`
  // the bars are drawn against the best savings, in the cents shown: a station that saves 0,00 $ has no bar.
  // A cent at least, so nothing divides by zero
  const best = Math.max(1, shown.best.realCents)
  return (
    <>
      <span className="list-row-rank">{rank}</span>
      <BrandBadge brand={station.brand} size={46} />
      <span className="list-row-main">
        <b>{stationName(station)}</b>
        <small>
          {ranked.km >= 0.05 && (
            <>
              <span>{fmtDistance(ranked.km, ranked.estimated)}</span>
              <i />
            </>
          )}
          <em>{isReference && !shown.referencePicked ? 'la plus proche' : townOf(station) || stationWhere(station)}</em>
          <StalePrice station={station} fuel={fuel} />
        </small>
      </span>
      <span className="price-pill list-row-price">
        {fmtPrice(ranked.price)}
        <small>¢/L</small>
      </span>
      <span className="list-row-low">
        <span className="list-row-bar">
          <i style={{ transform: `scaleX(${clamp(ranked.realCents / best, 0, 1)})` }} />
        </span>
        {isReference ? (
          <span className="list-row-ref">Référence</span>
        ) : (
          <span
            className="list-row-savings"
            data-gain={ranked.realCents > 0 || undefined}
            data-neg={ranked.realCents < 0 || undefined}
          >
            {rank != null && rank <= LIVE_ROWS ? <Odometer value={amount} /> : amount}
          </span>
        )}
      </span>
    </>
  )
}

/** What the row of a station says in the overview of a place: its rank by price, who, where, its price. */
export function OverviewRow({ station, rank, fuel }: { station: Station; rank: number; fuel: Fuel }) {
  return (
    <>
      <span className="list-row-rank">{rank}</span>
      <BrandBadge brand={station.brand} size={46} />
      <span className="list-row-main">
        <b>{stationName(station)}</b>
        <small>
          <em>{stationWhere(station)}</em>
          <StalePrice station={station} fuel={fuel} />
        </small>
      </span>
      <span className="price-pill list-row-price">
        {fmtPrice(station.prices[fuel]!)}
        <small>¢/L</small>
      </span>
    </>
  )
}

/** The road distances are OpenStreetMap's roads (ODbL): credited under the list wherever one is shown. */
export function RoadCredit({ shown }: { shown: Shown }) {
  if (shown.kind !== 'ranking' || shown.list.every((ranked) => ranked.estimated)) return null
  return (
    <p className="source-line list-credit">
      Routes{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © les contributeurs d’OpenStreetMap
      </a>
    </p>
  )
}

/** A row of an overview on a phone: a tap starts from its station. */
function PlainRowButton({
  station,
  fuel,
  best,
  onPick,
  children,
}: {
  station: Station
  fuel: Fuel
  best: boolean
  onPick: (id: string) => void
  children: React.ReactNode
}) {
  const stale = useStalePrice(station, fuel)
  return (
    <button
      className="list-row plain"
      data-best={best || undefined}
      onClick={() => onPick(station.id)}
      aria-label={`${stationName(station)}, ${stationWhere(station)}, ${fmtPrice(station.prices[fuel]!)} cents le litre${stale == null ? '' : ` (${stalePriceWords(stale).toLowerCase()})`}. Partir de cette station`}
    >
      {children}
    </button>
  )
}

/** A ranked row on a phone: a tap shows its station, a tap on the one in front unfolds its card. */
function RankedRowButton({
  ranked,
  rank,
  fuel,
  on,
  onClick,
  children,
}: {
  ranked: Ranked
  rank: number
  fuel: Fuel
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  const stale = useStalePrice(ranked.station, fuel)
  return (
    <button
      className="list-row"
      data-on={on || undefined}
      data-best={rank === 1 || undefined}
      data-ref={ranked.isReference || undefined}
      onClick={onClick}
      aria-label={`${rankedRowName(ranked, rank, stale)}. Voir sur la carte`}
    >
      {children}
    </button>
  )
}

export function StationList({ fuel, shown, selectedId, onPick, onUnfold }: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  let rows: React.ReactNode = null
  if (shown.kind === 'overview') {
    rows = shown.stations.map((station, i) => (
      <li key={station.id}>
        <PlainRowButton station={station} fuel={fuel} best={i === 0} onPick={onPick}>
          <OverviewRow station={station} rank={i + 1} fuel={fuel} />
        </PlainRowButton>
      </li>
    ))
  }
  if (shown.kind === 'ranking') {
    rows = shown.list.map((ranked, i) => {
      const { id } = ranked.station
      return (
        <motion.li key={id} layout={i < LIVE_ROWS ? 'position' : false} transition={spring}>
          <RankedRowButton
            ranked={ranked}
            rank={i + 1}
            fuel={fuel}
            on={id === selectedId}
            onClick={() => (id === selectedId ? onUnfold() : onPick(id))}
          >
            <RankedRow ranked={ranked} rank={i + 1} shown={shown} fuel={fuel} />
          </RankedRowButton>
        </motion.li>
      )
    })
  }
  return (
    <>
      <ol className="station-list">{rows}</ol>
      <RoadCredit shown={shown} />
    </>
  )
}
