// Phone: the controls over the map, the cards above the list's head, and the list that opens over the map.
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { CardRail } from './CardRail'
import type { LayoutProps } from './layout'
import { CARD_HEIGHT, PHONE, phoneCardWidth } from './layout'
import { ListSheet } from './ListSheet'
import { SourceLine } from './SourceLine'
import { StationCount, StationList } from './StationList'
import { TopControls } from './TopControls'

export function PhoneLayout({
  width,
  height,
  controls,
  shown,
  front,
  screen,
  settings,
  actions,
  outOfDateSince,
}: LayoutProps) {
  const still = useReducedMotion()
  // where the list sheet sits; the cards and the darkening of the map follow it
  const sheetHeight = height - PHONE.topControls
  const closedY = sheetHeight - PHONE.listPeek
  const listY = useMotionValue(closedY)
  const darkening = useTransform(listY, [closedY, 0], [0, 0.4])
  const railBottom = PHONE.listPeek + PHONE.railGap
  const unfolded = shown.kind === 'ranking' && screen.unfolded
  return (
    <>
      <motion.div className="list-scrim" style={{ opacity: darkening }} aria-hidden />
      <TopControls {...controls} />
      <AnimatePresence>
        {unfolded && (
          <motion.div
            key="dim"
            className="card-dim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: still ? 0 : 0.25 }}
            onClick={actions.fold}
            aria-hidden
          />
        )}
      </AnimatePresence>
      {shown.kind === 'ranking' && (
        <CardRail
          shown={shown}
          front={front}
          unfolded={unfolded}
          settings={settings}
          actions={actions}
          listOpen={screen.listOpen}
          listY={listY}
          closedY={closedY}
          cardWidth={phoneCardWidth(width)}
          bottom={railBottom}
          moreMax={height - railBottom - CARD_HEIGHT - PHONE.headroom}
        />
      )}
      {shown.kind !== 'nothing' && (
        <ListSheet
          y={listY}
          height={sheetHeight}
          closedY={closedY}
          open={screen.listOpen}
          onOpen={actions.setListOpen}
          count={<StationCount shown={shown} />}
          source={<SourceLine className="list-source" short outOfDateSince={outOfDateSince} />}
        >
          <StationList
            fuel={settings.fuel}
            shown={shown}
            selectedId={shown.kind === 'ranking' ? shown.cards[front]?.station.id : undefined}
            onPick={actions.pick}
            onUnfold={actions.unfold}
          />
        </ListSheet>
      )}
    </>
  )
}
