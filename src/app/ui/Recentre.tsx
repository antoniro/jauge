// The round button on the map that brings it back to the person, as in any maps app. It is there whenever the map
// has a position, and its icon says whether the map is on them (filled in) or was moved away (an outline).
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { IconRecentre } from './icons'
import { SPRING, STILL } from './motion'

interface Props {
  shown: boolean
  /** the map shows the person where it last put them */
  centred: boolean
  /** how far up it sits, in px: just above whatever covers the bottom of the map */
  lift: number
  onRecentre: () => void
}

export function Recentre({ shown, centred, lift, onRecentre }: Props) {
  const spring = useReducedMotion() ? STILL : SPRING
  return (
    <AnimatePresence>
      {shown && (
        <motion.button
          key="recentre"
          className="recentre"
          data-centred={centred || undefined}
          initial={{ opacity: 0, scale: 0.6, y: -lift }}
          animate={{ opacity: 1, scale: 1, y: -lift }}
          exit={{ opacity: 0, scale: 0.6 }}
          whileTap={{ scale: 0.9 }}
          transition={spring}
          onClick={onRecentre}
          aria-label="Recentrer la carte sur ma position"
        >
          <IconRecentre />
        </motion.button>
      )}
    </AnimatePresence>
  )
}
