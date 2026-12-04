// The stations as list rows: ranked by real savings, or in the overview of a place simply by posted price.
// Shared by the phone's list sheet and the wide side panel.
import { motion, useReducedMotion } from 'motion/react'
import { fmtDistance, fmtPrice, signedCents } from '../domain/format'
import type { Shown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import type { Fuel, Station } from '../domain/station'
import { stationName, stationWhere, townOf } from '../domain/station'
import { BrandBadge } from './BrandBadge'
import { clamp } from './clamp'
import { SPRING, STILL } from './motion'
import { Odometer } from './Odometer'

/** Rows that get rolling digits and slide to their new rank; the rest update at once. */
const LIVE_ROWS = 12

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

export function StationList({ fuel, shown, selectedId, onPick, onUnfold }: Props) {
  const spring = useReducedMotion() ? STILL : SPRING

  const overviewRow = (station: Station, i: number) => (
    <li key={station.id}>
      <button
        className="list-row plain"
        data-best={i === 0 || undefined}
        onClick={() => onPick(station.id)}
        aria-label={`${stationName(station)}, ${stationWhere(station)}, ${fmtPrice(station.prices[fuel]!)} cents le litre. Partir de cette station`}
      >
        <span className="list-row-rank">{i + 1}</span>
        <BrandBadge brand={station.brand} size={46} />
        <span className="list-row-main">
          <b>{stationName(station)}</b>
          <small>{stationWhere(station)}</small>
        </span>
        <span className="price-pill list-row-price">
          {fmtPrice(station.prices[fuel]!)}
          <small>¢/L</small>
        </span>
      </button>
    </li>
  )

  const rankedRow = (ranked: Ranked, i: number, best: number, closestByDefault: boolean) => {
    const { station, isReference } = ranked
    const live = i < LIVE_ROWS
    const saves = !isReference && ranked.realCents > 0
    const loses = !isReference && ranked.realCents < 0
    const amount = `${signedCents(-ranked.realCents)} $`
    return (
      <motion.li key={station.id} layout={live ? 'position' : false} transition={spring}>
        <button
          className="list-row"
          data-on={station.id === selectedId || undefined}
          data-best={i === 0 || undefined}
          data-ref={isReference || undefined}
          onClick={() => (station.id === selectedId ? onUnfold() : onPick(station.id))}
          aria-label={`${i + 1}. ${stationName(station)}, ${fmtPrice(ranked.price)} cents le litre, différence réelle ${amount}. Voir sur la carte`}
        >
          <span className="list-row-rank">{i + 1}</span>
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
              {isReference && closestByDefault ? 'la plus proche' : townOf(station) || stationWhere(station)}
            </small>
          </span>
          <span className="price-pill list-row-price">
            {fmtPrice(ranked.price)}
            <small>¢/L</small>
          </span>
          <span className="list-row-bar">
            <i style={{ transform: `scaleX(${clamp(ranked.realCents / best, 0, 1)})` }} />
          </span>
          {isReference ? (
            <span className="list-row-ref">Référence</span>
          ) : (
            <span className="list-row-savings" data-gain={saves || undefined} data-neg={loses || undefined}>
              {live ? <Odometer value={amount} /> : amount}
            </span>
          )}
        </button>
      </motion.li>
    )
  }

  let rows: React.ReactNode = null
  if (shown.kind === 'overview') rows = shown.stations.map(overviewRow)
  if (shown.kind === 'ranking') {
    // the bars are drawn against the best savings, in the cents shown: a station that saves 0,00 $ has no bar.
    // A cent at least, so nothing divides by zero
    const best = Math.max(1, shown.best.realCents)
    rows = shown.list.map((ranked, i) => rankedRow(ranked, i, best, !shown.referencePicked))
  }
  // the road distances are OpenStreetMap's roads (ODbL): credited wherever one is shown
  const byRoad = shown.kind === 'ranking' && shown.list.some((ranked) => !ranked.estimated)
  return (
    <>
      <ol className="station-list">{rows}</ol>
      {byRoad && (
        <p className="source-line list-credit">
          Routes{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © les contributeurs d’OpenStreetMap
          </a>
        </p>
      )}
    </>
  )
}
