// "Chercher ici": offered once the person has moved the map until their starting point left the screen.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Place } from '../domain/places'
import { IconSearch } from './icons'
import { SPRING, STILL } from './motion'

const hidden = { opacity: 0, y: -10, x: '-50%' }

export function SearchHere({ place, onSearch }: { place: Place | null; onSearch: () => void }) {
  const spring = useReducedMotion() ? STILL : SPRING
  return (
    <AnimatePresence>
      {place && (
        <motion.button
          key="here"
          className="search-here"
          initial={hidden}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={hidden}
          transition={spring}
          onClick={onSearch}
          aria-label={`Chercher les stations autour de ${place.name}`}
        >
          <IconSearch />
          Chercher ici
        </motion.button>
      )}
    </AnimatePresence>
  )
}
