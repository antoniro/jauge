// The reference the person picked, in the column's head: always in view, wherever the column is scrolled to. The
// chip itself leads to the reference's station (as "vs" on a card does); its × lets the pick go, as the × of the
// "Ta référence" label on the reference's card does: back to the closest station, or, in a place, to its overview.
import { fmtPrice } from '../../domain/format'
import type { Ranked } from '../../domain/ranking'
import { stationName } from '../../domain/station'
import { BrandBadge } from '../BrandBadge'
import { IconCloseSmall } from '../icons'

interface Props {
  reference: Ranked
  onStation: (id: string) => void
  onDrop: () => void
}

export function ReferenceChip({ reference, onStation, onDrop }: Props) {
  const { station, price } = reference
  const name = stationName(station)
  return (
    <div className="ref-chip">
      <button
        className="ref-chip-main"
        aria-label={`Ta référence : ${name}, ${fmtPrice(price)} cents le litre. La voir`}
        onClick={() => onStation(station.id)}
      >
        <span className="ref-chip-words">Ta référence</span>
        <BrandBadge brand={station.brand} size={22} />
        <b>{name}</b>
        <span className="ref-chip-price">{fmtPrice(price)}</span>
      </button>
      <button className="ref-chip-drop" aria-label={`Ne plus prendre ${name} comme référence`} onClick={onDrop}>
        <IconCloseSmall />
      </button>
    </div>
  )
}
