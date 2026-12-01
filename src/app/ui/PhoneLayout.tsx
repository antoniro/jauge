// Phone: the controls over the map, the cards above the list's head, and the list that opens over the map.
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import type { Shown } from '../domain/looking'
import type { Fuel } from '../domain/station'
import type { Screen } from '../state/screen'
import type { Actions } from '../state/useScreen'
import { CardRail } from './CardRail'
import { ListSheet } from './ListSheet'
import { paintRelief } from './relief'
import type { Controls } from './TopControls'
import { TopControls } from './TopControls'

/** The list's head: all that shows of it when closed. */
export const LIST_PEEK = 80
/** The top controls stay visible above the open list. */
const TOP_CONTROLS = 108

interface Props {
  height: number
  dark: boolean
  controls: Controls
  shown: Shown
  /** index of the card in front */
  front: number
  screen: Screen
  fuel: Fuel
  actions: Actions
  count: ReactNode
  list: ReactNode
}

export function PhoneLayout({ height, dark, controls, shown, front, screen, fuel, actions, count, list }: Props) {
  const still = useReducedMotion()
  const relief = useMemo(() => paintRelief(390, 340, dark), [dark])
  // where the list sheet sits; the cards and the darkening of the map follow it
  const sheetHeight = height - TOP_CONTROLS
  const closedY = sheetHeight - LIST_PEEK
  const listY = useMotionValue(closedY)
  const darkening = useTransform(listY, [closedY, 0], [0, 0.4])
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
          fuel={fuel}
          actions={actions}
          listOpen={screen.listOpen}
          listY={listY}
          closedY={closedY}
          bottom={LIST_PEEK + 12}
          moreMax={height - LIST_PEEK - 12 - 232 - 30}
        />
      )}
      {shown.kind !== 'nothing' && (
        <ListSheet
          y={listY}
          height={sheetHeight}
          closedY={closedY}
          open={screen.listOpen}
          onOpen={actions.setListOpen}
          relief={relief}
          count={count}
        >
          {list}
        </ListSheet>
      )}
    </>
  )
}
