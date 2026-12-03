// The sheet behind "Prix inexact ?": whose price it is, then a link to the Régie, where prices are corrected.
// The Régie's site has no page per station and no form another site can post to (docs/design/behaviour.md).
import { FUEL_LABEL, fmtPrice } from '../domain/format'
import type { Fuel } from '../domain/station'
import type { Reported } from '../state/screen'
import { stationName, stationWhere } from '../domain/station'
import { BrandBadge } from './BrandBadge'
import { IconFlag } from './icons'

export function ReportPrice({ fuel, ranked }: { fuel: Fuel; ranked: Reported }) {
  const { station, price } = ranked
  return (
    <div className="report">
      <h2>Ce prix est inexact ?</h2>
      <div className="report-station">
        <BrandBadge brand={station.brand} size={46} />
        <div>
          <b>{stationName(station)}</b>
          <small>{stationWhere(station)}</small>
        </div>
        <p>
          <small>{FUEL_LABEL[fuel]}</small>
          <span className="price-pill">
            {fmtPrice(price)}
            <small>¢/L</small>
          </span>
        </p>
      </div>
      <p>Chaque station déclare elle-même ses prix à la Régie de l’énergie. Jauge les affiche tels quels.</p>
      <a className="go-button" href="https://regieessencequebec.ca" target="_blank" rel="noreferrer">
        <IconFlag />
        Signaler à la Régie
      </a>
    </div>
  )
}
