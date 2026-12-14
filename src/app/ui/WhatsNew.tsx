// "Nouveauté": "Sur mon trajet" told once to someone who knew Jauge before it (docs/design/behaviour.md, "What is
// new"). A small drawing of a drive says most of it: the direct road, and the one through the best stop. Who sees
// it is decided in state/whatsNew.ts.
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { IconClose } from './icons'
import { SPRING, STILL } from './motion'

interface Props {
  /** a computer: a click instead of a tap, and the place chip over the map */
  wide: boolean
  /** seen, and left for later: "Plus tard", the cross, Escape, a press beside it */
  onClose: () => void
  /** seen, and "Sur mon trajet" opens */
  onTry: () => void
}

/** French punctuation stays with its words: never « at the end of a line, or : at the start of the next. */
const NBSP = '\u00a0'

/** The drive through the best stop, start to destination: drawn once as the panel arrives. */
const VIA =
  'M56 107.1 L94 104.3 Q104 103.6 103.3 93.6 L100.9 61.6 Q100.2 51.6 110.2 50.9 L236.2 41.5 Q246.2 40.8 246.9 50.8 L249.3 82.8 Q250 92.8 260 92.1 L296 89.5'

/**
 * A corner of map, drawn as "Sur mon trajet" draws a drive: a ring where it starts, a square where it ends, the
 * direct road as a faint dashed line where the two part, and the drive through the best stop, under its orange sign.
 */
function Drive({ still }: { still: boolean }) {
  const drawn = still
    ? { initial: false as const }
    : {
        initial: { pathLength: 0 },
        animate: { pathLength: 1 },
        transition: { duration: 0.7, delay: 0.2, ease: [0.3, 0, 0.2, 1] as const },
      }
  return (
    <figure className="news-drive" aria-hidden>
      <svg viewBox="0 0 360 136" preserveAspectRatio="xMidYMid slice">
        <path className="news-water" d="M292 136 C298 116 328 106 360 111 V136 Z" />
        <g className="news-road">
          <path d="M-10 111.9 L370 84.2" strokeWidth="9" />
          <path d="M-14.5 60.1 L375.8 31.2" />
          <path d="M33 143 L22 -8" />
          <path d="M106.9 143.5 L95.8 -8.2" />
          <path d="M179.3 143 L168.2 -8" />
          <path d="M253.6 142.7 L242.6 -9.1" />
          <path d="M319.5 87.8 L312.5 -8" />
        </g>
        <path className="news-direct" d="M104 103.6 L250 92.8" />
        <motion.path className="news-casing" d={VIA} {...drawn} />
        <motion.path className="news-via" d={VIA} {...drawn} />
        <circle className="news-halo" cx="56" cy="107.1" r="11" />
        <circle className="news-from" cx="56" cy="107.1" r="6.5" />
        <rect className="news-halo" x="285" y="78.5" width="22" height="22" rx="7" />
        <rect className="news-to" x="287" y="80.5" width="18" height="18" rx="5" />
        <motion.g
          className="news-sign"
          style={{ originX: 0.5, originY: 1 }}
          initial={still ? false : { opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={still ? STILL : { ...SPRING, delay: 0.55 }}
        >
          <rect x="167.5" y="31.5" width="9" height="9" rx="2" transform="rotate(45 172 36)" />
          <rect x="147" y="12" width="50" height="24" rx="9" />
          <text x="172" y="29.5">
            152,9
          </text>
        </motion.g>
      </svg>
    </figure>
  )
}

export function WhatsNew({ wide, onClose, onTry }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const go = useRef<HTMLButtonElement>(null)
  const still = useReducedMotion() ?? false
  const present = useIsPresent()
  /** a phone's width (styles/whatsnew.css): it stands on the bottom edge, and rises from it */
  const [sheet] = useState(() => matchMedia('(width < 540px)').matches)
  /** a press that began beside the panel, on the dimmed screen */
  const pressedBeside = useRef(false)

  // over everything, and the keyboard on the main button; back where it was once closed (the browser's doing)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    go.current?.focus({ preventScroll: true })
    return () => el.close()
  }, [])

  const away = sheet ? { y: '100%' } : { y: 16, opacity: 0 }
  return (
    <motion.dialog
      ref={dialog}
      className="news"
      data-leaving={!present || undefined}
      aria-labelledby="news-kind news-title"
      aria-describedby="news-words"
      // Escape leaves the way everything else does here, not at once
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        pressedBeside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (pressedBeside.current && e.target === e.currentTarget) onClose()
      }}
      initial={away}
      animate={{ y: 0, opacity: 1 }}
      exit={away}
      transition={still ? STILL : SPRING}
    >
      <div className="news-in">
        <header>
          <p id="news-kind" className="news-kind">
            Nouveauté
          </p>
          <button aria-label="Fermer" onClick={onClose}>
            <IconClose />
          </button>
        </header>
        <Drive still={still} />
        <h2 id="news-title">Le meilleur plein, sur ton trajet</h2>
        <div id="news-words">
          <p>
            Tu dis où tu vas{NBSP}: une adresse, un quartier, une ville ou un code postal, partout au Québec. Jauge
            trouve l’arrêt qui te fait vraiment économiser, détour compris.
          </p>
          <p className="news-where">
            À retrouver quand tu veux{NBSP}:{' '}
            {wide ? 'clique sur l’endroit, en haut de la carte' : 'touche l’endroit, en haut de l’écran'}, puis «{NBSP}
            Sur mon trajet{NBSP}».
          </p>
        </div>
        <div className="news-actions">
          <button className="news-later" onClick={onClose}>
            Plus tard
          </button>
          <button
            ref={go}
            className="go-button news-try"
            onClick={() => {
              // closed at once: the planner takes its place, with nothing sliding away under it
              dialog.current?.close()
              onTry()
            }}
          >
            Essayer
          </button>
        </div>
      </div>
    </motion.dialog>
  )
}
