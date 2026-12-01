// Wide screens: the list in a panel on the left, always in view, and the selected station's card docked on the map.
import type { LayoutProps } from './layout'
import { CARD_HEIGHT, WIDE } from './layout'
import { SidePanel } from './SidePanel'
import { SourceLine } from './SourceLine'
import { StationCard } from './StationCard'
import { StationCount } from './StationList'

export function WideLayout({
  height,
  controls,
  shown,
  front,
  screen,
  settings,
  actions,
  staleSince,
  list,
}: LayoutProps) {
  const card = shown.kind === 'ranking' ? shown.cards[front] : undefined
  return (
    <>
      <SidePanel
        controls={controls}
        count={shown.kind !== 'nothing' && <StationCount shown={shown} />}
        source={<SourceLine className="side-panel-source" staleSince={staleSince} />}
      >
        {list}
      </SidePanel>
      {shown.kind === 'ranking' && card && (
        <div
          className="card-dock"
          style={{ ['--more-max' as string]: `${height - WIDE.dockBottom - CARD_HEIGHT - WIDE.headroom}px` }}
        >
          <StationCard
            key={card.ranked.station.id}
            card={card}
            front
            unfolded={screen.unfolded}
            settings={settings}
            shown={shown}
            actions={actions}
          />
        </div>
      )}
    </>
  )
}
