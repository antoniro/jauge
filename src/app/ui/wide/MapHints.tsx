// Wide screens: what is drawn over the map about the station pointed at (state/pointed.ts). The price under the
// mouse says whose it is and, when it is compared, what it would save. A station pointed at in the column that the
// map does not show waits as a small price with an arrow at the edge of the map: the map itself only moves when
// asked.
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { fmtDistance, fmtPrice, signedCents } from '../../domain/format'
import type { Shown } from '../../domain/looking'
import type { Fuel, Station } from '../../domain/station'
import { stationName, stationWhere, townOf } from '../../domain/station'
import { useSpot } from '../../state/pointed'
import { BrandBadge } from '../BrandBadge'
import { clamp } from '../clamp'
import { IconRight } from '../icons'
import { WIDE } from '../layout'

/** The air the tip keeps between itself and the price it is about, and the edges of the map, in px. */
const TIP_AIR = { price: 12, edge: 8 }

interface Props {
  shown: Shown
  /** every station: a price on the map can be one that is not listed (past the area compared, or in no overview) */
  stations: Station[]
  fuel: Fuel
}

export function MapHints({ shown, stations, fuel }: Props) {
  const spot = useSpot()
  const tip = useRef<HTMLDivElement>(null)
  // The tip stands above its price, in the middle. Where it would leave the map or go under the controls, it
  // moves aside just enough, or hangs under the price instead, never higher than under the row of controls
  useLayoutEffect(() => {
    const el = tip.current
    const map = el?.offsetParent
    if (!el || !map || !spot) return
    const half = el.offsetWidth / 2 + TIP_AIR.edge
    const leftmost = (map.querySelector('.column')?.getBoundingClientRect().right ?? 0) + half
    const x = clamp(spot.x, leftmost, Math.max(leftmost, map.clientWidth - half))
    const noRoomAbove = spot.y - TIP_AIR.price - el.offsetHeight < WIDE.controls
    const under = Math.max((spot.under ?? spot.y) + TIP_AIR.price, WIDE.controls - TIP_AIR.edge)
    el.style.left = `${x}px`
    // the styles lift it by its own height: `top` is where its bottom edge goes
    el.style.top = `${noRoomAbove ? under + el.offsetHeight : spot.y - TIP_AIR.price}px`
  })
  if (!spot) return null
  // compared when it is ranked, or kept beside the ranking (the selected station, past the area compared)
  const ranking = shown.kind === 'ranking' ? shown : null
  const ranked =
    ranking?.list.find((r) => r.station.id === spot.id) ??
    (ranking?.kept?.station.id === spot.id ? ranking.kept : undefined)
  const station = ranked?.station ?? stations.find((s) => s.id === spot.id)
  const at = { left: spot.x, top: spot.y }

  if (spot.from === 'column') {
    const price = station?.prices[fuel]
    if (!spot.outside || price == null) return null
    const best = ranking?.best.station.id === spot.id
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
    <div key={spot.id} ref={tip} className="map-tip" role="tooltip">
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
