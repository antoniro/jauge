// Wide screens: the list in a panel on the left, always in view, and the selected station's card docked on the map.
import type { ReactNode } from 'react'
import type { Shown } from '../domain/looking'
import type { Fuel } from '../domain/station'
import type { Actions } from '../state/useScreen'
import { SidePanel } from './SidePanel'
import { StationCard } from './StationCard'
import type { Controls } from './TopControls'

interface Props {
  height: number
  controls: Controls
  shown: Shown
  /** index of the card in front */
  front: number
  unfolded: boolean
  fuel: Fuel
  actions: Actions
  count: ReactNode
  list: ReactNode
}

export function WideLayout({ height, controls, shown, front, unfolded, fuel, actions, count, list }: Props) {
  const card = shown.kind === 'ranking' ? shown.cards[front] : undefined
  return (
    <>
      <SidePanel controls={controls} count={count}>
        {list}
      </SidePanel>
      {shown.kind === 'ranking' && card && (
        <div className="card-dock" style={{ ['--more-max' as string]: `${height - 28 - 232 - 36}px` }}>
          <StationCard
            key={card.ranked.station.id}
            card={card}
            front
            unfolded={unfolded}
            fuel={fuel}
            shown={shown}
            actions={actions}
          />
        </div>
      )}
    </>
  )
}
