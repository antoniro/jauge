// A sheet: rises from the bottom over a scrim (drag it down to close). On a wide screen, where what opens hangs from
// its control instead (wide/Popover), only the place search of the first-open screen is one: a panel in the middle
// of the window.
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { IconClose } from './icons'
import { SPRING, STILL } from './motion'

interface Props {
  open: boolean
  onClose: () => void
  wide: boolean
  label: string
  children: ReactNode
}

export function Sheet({ open, onClose, wide, label, children }: Props) {
  const controls = useDragControls()
  const still = useReducedMotion()
  const hidden = wide ? { y: 16, opacity: 0 } : { y: '100%' }
  return (
    <AnimatePresence>
      {open && !wide && (
        <motion.div
          key="scrim"
          className="sheet-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          aria-hidden
        />
      )}
      {open && (
        <motion.section
          key="sheet"
          className="sheet"
          data-wide={wide || undefined}
          role="dialog"
          aria-modal
          aria-label={label}
          initial={hidden}
          animate={wide ? { y: 0, opacity: 1 } : { y: 0 }}
          exit={hidden}
          transition={still ? STILL : SPRING}
          drag={wide ? false : 'y'}
          dragControls={controls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, drag) => {
            if (drag.offset.y > 110 || drag.velocity.y > 600) onClose()
          }}
        >
          <div className="sheet-grab" onPointerDown={(e) => controls.start(e)}>
            <span className="grab-handle" aria-hidden />
          </div>
          <button className="sheet-close" onClick={onClose} aria-label="Fermer">
            <IconClose />
          </button>
          <div className="sheet-body">{children}</div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
