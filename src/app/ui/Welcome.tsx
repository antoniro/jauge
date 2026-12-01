// First open: what Jauge does, and where to look (around me, or a place chosen by hand).
import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { IconLocate, IconSearch } from './icons'
import { SPRING, STILL } from './motion'
import { paintRelief } from './relief'
import { SourceLine } from './SourceLine'
import { Wordmark } from './Wordmark'

interface Props {
  dark: boolean
  wide: boolean
  locating: boolean
  onNear: () => void
  onChoose: () => void
}

export function Welcome({ dark, wide, locating, onNear, onChoose }: Props) {
  const still = useReducedMotion()
  const relief = useMemo(() => (wide ? paintRelief(720, 450, dark, 11) : paintRelief(390, 844, dark, 11)), [dark, wide])
  /** each line rises into place a little after the one above it */
  const rise = (step: number) => ({
    initial: { opacity: 0, y: still ? 0 : 26 },
    animate: { opacity: 1, y: 0 },
    transition: still ? STILL : { ...SPRING, delay: 0.12 + step * 0.09 },
  })
  return (
    <motion.div
      className="welcome"
      data-wide={wide || undefined}
      style={{ ['--relief' as string]: `url(${relief})` }}
      exit={{ opacity: 0, y: still ? 0 : -40 }}
      transition={{ duration: still ? 0 : 0.32, ease: [0.4, 0, 1, 1] }}
    >
      <motion.div {...rise(0)}>
        <Wordmark />
      </motion.div>
      <h1>
        <motion.span className="thin" {...rise(1)}>
          Le plein
        </motion.span>
        <motion.span className="bold" {...rise(2)}>
          moins cher,
        </motion.span>
        <motion.span className="thin" {...rise(3)}>
          détour compris.
        </motion.span>
      </h1>
      <motion.div className="welcome-actions" {...rise(5)}>
        <button className="go-button" onClick={onNear} aria-busy={locating}>
          <span className={locating ? 'spinning' : ''}>
            <IconLocate />
          </span>
          Autour de moi
        </button>
        <button className="ghost-button" onClick={onChoose}>
          <IconSearch />
          Choisir un endroit
        </button>
      </motion.div>
      <motion.div {...rise(6)}>
        <SourceLine className="source-line" />
      </motion.div>
    </motion.div>
  )
}
