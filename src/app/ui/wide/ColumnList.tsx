// The stations as the list of a wide screen's column: the phone's rows, where a click only selects a station and
// the round chevron button at the end of a row opens its details under it. Ranked by real savings; in the overview
// of a place, by posted price, and the selected row offers to start from its station.
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { memo, useContext, useRef } from 'react'
import { fmtMoney, fmtPrice, stalePriceWords } from '../../domain/format'
import type { Shown } from '../../domain/looking'
import { fillCents } from '../../domain/ranking'
import type { Fuel, Station } from '../../domain/station'
import { stalePriceDays, stationName, stationWhere } from '../../domain/station'
import { pointed } from '../../state/pointed'
import { PricesAt } from '../../state/pricesAt'
import type { Settings } from '../../state/settings'
import type { Actions } from '../../state/useScreen'
import { IconDown, IconPinMark } from '../icons'
import { SPRING, STILL } from '../motion'
import { Odometer } from '../Odometer'
import { LIVE_ROWS, listedIn, rankedRowName } from '../rows'
import { OverviewRow, RankedRow, RoadCredit } from '../StationList'
import { OverviewDetails, RankedDetails } from './RowDetails'
import { Unfold } from './Unfold'
import { useSkippedSize } from './useSkippedSize'

interface Props {
  shown: Shown
  settings: Settings
  actions: Actions
  /** the selected station: its row is the raised one */
  activeId: string | null
  /** the station whose details are open */
  openId: string | null
  /** a row was clicked: its station becomes the selected one */
  onStation: (id: string) => void
  /** a row's chevron button, or Enter on the row: its details open, or close */
  onDetails: (id: string) => void
}

/**
 * Drawn again only when what it shows changes: not when the column switches between its two views, which would cost
 * the switch its first frames.
 */
export const ColumnList = memo(function ColumnList({
  shown,
  settings,
  actions,
  activeId,
  openId,
  onStation,
  onDetails,
}: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  const rows = useRef<HTMLOListElement>(null)
  // the rows out of view are skipped, at the height of a plain row (not the selected one, nor one with its details
  // open, nor the one kept apart at the end)
  useSkippedSize(rows, '--row-size', (li) => !li.matches('[data-on], [data-open], [data-kept]'))
  /** the row's place in the list: the selected one is raised, and its price on the map lights up with the row */
  // a stale price is said in a row's name too: the mark under its name is not read out
  const pricesAt = useContext(PricesAt)
  const staleDays = (station: Station, fuel: Fuel) => (pricesAt ? stalePriceDays(station, fuel, pricesAt) : null)
  const staleWords = (station: Station, fuel: Fuel) => {
    const days = staleDays(station, fuel)
    return days == null ? '' : ` (${stalePriceWords(days).toLowerCase()})`
  }
  const place = (id: string) => ({
    'data-row': id,
    'data-on': id === activeId || undefined,
    'data-open': id === openId || undefined,
    onMouseEnter: () => pointed.set({ id, from: 'column' }),
    onMouseLeave: () => pointed.set(null),
  })
  /** the row itself: a click (or Space) selects its station, Enter opens its details */
  const row = (id: string) => ({
    'data-id': id,
    'data-on': id === activeId || undefined,
    'aria-current': id === activeId || undefined,
    onClick: () => onStation(id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      onDetails(id)
    },
    // the keyboard on a row points at its station, as the mouse does
    onFocus: (e: React.FocusEvent) => e.currentTarget.matches(':focus-visible') && pointed.set({ id, from: 'column' }),
    onBlur: () => pointed.set(null),
  })
  /** the round button at the end of the row: the one way into its details, and out of them */
  const opener = (id: string, name: string) => (
    <button
      className="row-open"
      aria-expanded={id === openId}
      aria-label={`${id === openId ? 'Fermer les détails' : 'Voir les détails'} : ${name}`}
      onClick={() => onDetails(id)}
    >
      <IconDown />
    </button>
  )
  const details = (id: string, content: () => ReactNode) => (
    <Unfold open={id === openId} className="row-more">
      {content}
    </Unfold>
  )

  if (shown.kind === 'nothing') return null
  if (shown.kind === 'overview') {
    const { fuel, fillLitres } = settings
    return (
      <ol ref={rows} className="station-list">
        {shown.stations.map((station, i) => {
          const { id } = station
          const price = station.prices[fuel]!
          return (
            <li key={id} {...place(id)}>
              <div className="list-row-wrap">
                <button
                  className="list-row plain"
                  {...row(id)}
                  data-best={i === 0 || undefined}
                  aria-label={`${i + 1}. ${stationName(station)}, ${stationWhere(station)}, ${fmtPrice(price)} cents le litre${staleWords(station, fuel)}`}
                >
                  <OverviewRow station={station} rank={i + 1} fuel={fuel} />
                </button>
                {opener(id, stationName(station))}
              </div>
              {/* nothing is compared yet: what the fill-up costs here, and the way to start comparing from here */}
              <Unfold open={id === activeId} className="row-start">
                {() => (
                  <>
                    <p className="row-cost">
                      <b>
                        <Odometer value={`${fmtMoney(fillCents(price, fillLitres) / 100)} $`} />
                      </b>
                      <span>
                        <span>pour ton plein</span>
                        <span>
                          de <Odometer value={String(fillLitres)} /> L
                        </span>
                      </span>
                    </p>
                    <button className="outline-button" onClick={() => actions.pick(id)}>
                      <IconPinMark />
                      Partir d’ici
                    </button>
                  </>
                )}
              </Unfold>
              {details(id, () => (
                <OverviewDetails
                  station={station}
                  settings={settings}
                  cheapest={i === 0}
                  open={id === openId}
                  onReport={() => actions.openSheet('report')}
                />
              ))}
            </li>
          )
        })}
      </ol>
    )
  }
  const hasCard = new Set(shown.cards.map((ranked) => ranked.station.id))
  return (
    <>
      <ol ref={rows} className="station-list">
        {listedIn(shown).map((ranked, i) => {
          const { id } = ranked.station
          const rank = ranked === shown.kept ? null : i + 1
          return (
            // the first rows slide to their new rank when the ranking changes, and only then
            <motion.li
              key={id}
              {...place(id)}
              className={hasCard.has(id) ? 'has-card' : undefined}
              data-kept={rank == null || undefined}
              layout={i < LIVE_ROWS ? 'position' : false}
              layoutDependency={i}
              transition={spring}
            >
              <div className="list-row-wrap">
                <button
                  className="list-row"
                  {...row(id)}
                  data-best={i === 0 || undefined}
                  data-ref={ranked.isReference || undefined}
                  aria-label={rankedRowName(ranked, rank, staleDays(ranked.station, settings.fuel))}
                >
                  <RankedRow ranked={ranked} rank={rank} shown={shown} fuel={settings.fuel} />
                </button>
                {opener(id, stationName(ranked.station))}
              </div>
              {details(id, () => (
                <RankedDetails
                  ranked={ranked}
                  shown={shown}
                  settings={settings}
                  actions={actions}
                  open={id === openId}
                  onStation={onStation}
                />
              ))}
            </motion.li>
          )
        })}
      </ol>
      <RoadCredit shown={shown} />
    </>
  )
})
