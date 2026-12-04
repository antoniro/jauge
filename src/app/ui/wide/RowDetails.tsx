// What a row of the column's list unfolds to show: the same blocks as an unfolded card, without the card around
// them and without what the row above already says (who, the price, the amount).
import { FUEL_LABEL, fmtPrice } from '../../domain/format'
import type { RankingShown } from '../../domain/looking'
import type { Ranked } from '../../domain/ranking'
import type { Station } from '../../domain/station'
import { FUELS, stationWhere } from '../../domain/station'
import type { Settings } from '../../state/settings'
import type { Actions } from '../../state/useScreen'
import { IconFlag } from '../icons'
import { PriceChart } from '../PriceChart'
import { Comparison, GoButton } from '../StationCard'
import { StationDetails } from '../StationDetails'

interface RankedProps {
  ranked: Ranked
  shown: RankingShown
  settings: Settings
  actions: Actions
  /** the details are in view (not folding back) */
  open: boolean
  /** a row that leads to another station was pressed */
  onStation: (id: string) => void
}

/** A ranked station: its address, what it is compared with, why its amount, its other fuels, the chart, the actions. */
export function RankedDetails({ ranked, shown, settings, actions, open, onStation }: RankedProps) {
  const { station } = ranked
  return (
    <div
      className="station-card flat"
      data-open={open || undefined}
      data-best={ranked === shown.best || undefined}
      data-ref={ranked.isReference || undefined}
    >
      <p className="card-where">{stationWhere(station)}</p>
      <Comparison ranked={ranked} shown={shown} fillLitres={settings.fillLitres} onStation={onStation} />
      <div className="card-more-inner">
        <StationDetails fuel={settings.fuel} ranked={ranked} shown={shown} actions={actions} open={open} />
      </div>
      <GoButton station={station} routeApp={settings.routeApp} quiet={ranked !== shown.best} distance={ranked} />
    </div>
  )
}

interface OverviewProps {
  station: Station
  settings: Settings
  /** the cheapest station of the place: its main action is in the accent colour, as the best fill-up's is */
  cheapest: boolean
  open: boolean
  onReport: () => void
}

/**
 * A station in the overview of a place, where nothing is compared yet: its other fuels, the chart, the price
 * report and the way there. ("Partir d'ici" is on the row itself.)
 */
export function OverviewDetails({ station, settings, cheapest, open, onReport }: OverviewProps) {
  const { fuel } = settings
  return (
    <div className="station-card flat" data-open={open || undefined}>
      <div className="card-more-inner">
        <div className="other-fuels">
          {FUELS.filter((other) => other !== fuel).map((other) => (
            <p key={other}>
              <span>{FUEL_LABEL[other]}</span>
              <b>{station.prices[other] == null ? '—' : fmtPrice(station.prices[other])}</b>
            </p>
          ))}
        </div>
        <PriceChart key={fuel} station={station} fuel={fuel} inView={open} />
        <div className="card-actions">
          <button className="outline-button" data-action="report" onClick={onReport}>
            <IconFlag />
            Prix inexact ?
          </button>
        </div>
      </div>
      <GoButton station={station} routeApp={settings.routeApp} quiet={!cheapest} />
    </div>
  )
}
