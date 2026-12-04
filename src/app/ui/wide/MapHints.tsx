// Wide screens: what is drawn over the map about the station pointed at (state/pointed.ts). The price under the
// mouse says whose it is and what it would save. A station pointed at in the column that the map does not show
// waits as a small price with an arrow at the edge of the map: the map itself only moves when asked.
import type { ReactNode } from 'react'
import { fmtDistance, fmtPrice, signedCents } from '../../domain/format'
import type { Shown } from '../../domain/looking'
import type { Fuel, Station } from '../../domain/station'
import { stationName, stationWhere, townOf } from '../../domain/station'
import { useSpot } from '../../state/pointed'
import { BrandBadge } from '../BrandBadge'
import { IconRight } from '../icons'

export function MapHints({ shown, fuel }: { shown: Shown; fuel: Fuel }) {
  const spot = useSpot()
  if (!spot || shown.kind === 'nothing') return null
  const ranked = shown.kind === 'ranking' ? shown.list.find((r) => r.station.id === spot.id) : undefined
  const station = shown.kind === 'ranking' ? ranked?.station : shown.stations.find((s) => s.id === spot.id)
  const at = { left: spot.x, top: spot.y }

  if (spot.from === 'column') {
    const price = station?.prices[fuel]
    if (!spot.outside || price == null) return null
    const best = shown.kind === 'ranking' && shown.best.station.id === spot.id
    return (
      <div key={spot.id} className="edge-tag" data-best={best || undefined} style={at} aria-hidden>
        <span>{fmtPrice(price)}</span>
        <i style={{ rotate: `${spot.towards}deg` }}>
          <IconRight />
        </i>
      </div>
    )
  }

  if (!station) return null
  let amount: ReactNode = null
  if (ranked?.isReference) amount = <em className="map-tip-ref">Référence</em>
  else if (ranked) {
    amount = (
      <em data-gain={ranked.realCents > 0 || undefined} data-neg={ranked.realCents < 0 || undefined}>
        {signedCents(-ranked.realCents)} $
      </em>
    )
  }
  return (
    <div key={spot.id} className="map-tip" style={at} role="tooltip">
      <BrandBadge brand={station.brand} size={22} />
      <span>
        <b>{stationName(station)}</b>
        <small>{whereOf(station, ranked)}</small>
      </span>
      {amount}
    </div>
  )
}

/** Beside the name: how far a ranked station is, else where it is. */
function whereOf(station: Station, ranked?: { km: number; estimated: boolean }) {
  if (!ranked) return stationWhere(station)
  return ranked.km >= 0.05 ? fmtDistance(ranked.km, ranked.estimated) : townOf(station)
}
