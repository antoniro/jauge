// Wide screens: the panel on the left with the name, the global controls, the count, the list, and the source pinned at its bottom.
import type { ReactNode } from 'react'
import { FuelSwitch } from './FuelSwitch'
import { LitresStepper } from './LitresStepper'
import type { Controls } from './TopControls'
import { PlaceChip, SettingsButton } from './TopControls'
import { Wordmark } from './Wordmark'

interface Props {
  controls: Controls
  count: ReactNode
  /** where the prices come from */
  source: ReactNode
  children: ReactNode
}

export function SidePanel({ controls, count, source, children }: Props) {
  return (
    <aside className="side-panel" aria-label="Stations">
      <div className="side-panel-top">
        <div>
          <Wordmark />
          <span style={{ flex: 1 }} />
          <PlaceChip {...controls} />
          <SettingsButton {...controls} />
        </div>
        <div>
          <FuelSwitch fuel={controls.fuel} onChange={controls.onFuel} />
          <LitresStepper value={controls.fillLitres} onChange={controls.onLitres} />
        </div>
        {count && <p className="side-panel-count">{count}</p>}
      </div>
      <div className="side-panel-list">{children}</div>
      {source}
    </aside>
  )
}
