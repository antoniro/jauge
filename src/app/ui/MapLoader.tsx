// While the map loads on first opening: the app's fuel gauge on the relief, its needle rising from E as the map
// gets its code, its style, its first tiles and the prices, and reaching F when everything is there; the gauge
// then gives way to the map. A load quicker than a glance shows no gauge at all: the relief simply gives way.
// Its look is in styles/loader.css.
import type { CSSProperties } from 'react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { mapLoading, useMapLoading } from '../state/mapLoading'

/** A load done within this time shows no gauge: it fades in only after it. Also in styles/loader.css. */
const SHOW_AFTER_MS = 300
/** Once at F, the needle settles for this long before the gauge gives way. */
const AT_F_MS = 520
/** How long the gauge and the relief take to fade out. Also in styles/loader.css. */
const LEAVE_MS = 460

/** While nothing new comes, the needle still creeps up this often, by a little of what is left before ... */
const CREEP_MS = 900
/** ... this far above where the map has got (never to F on its own: only a map that is there reaches it) */
const CREEP_UP_TO = 0.2

/** The needle's angle from its resting place pointing left, in degrees: E at the bottom, F at the top. */
const angle = (needle: number) => -58 + 116 * needle
/** The marks between E and F, at a quarter, a half and three quarters. */
const TICKS = [0.25, 0.5, 0.75]

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props {
  /** what of the map the controls, the cards and the column cover, in px: the gauge sits in the middle of the rest */
  cover: { top: number; bottom: number; left: number }
  wide: boolean
}

export function MapLoader({ cover, wide }: Props) {
  const { needle: reached, ready } = useMapLoading()
  // a slow part (the map's code on a slow network) still moves the needle, ever more slowly, as a gauge filling
  const [crept, setCrept] = useState(0)
  useEffect(() => {
    if (ready || reducedMotion()) return
    const creep = setInterval(
      () =>
        setCrept(
          (was) => Math.max(was, reached) + (Math.min(0.92, reached + CREEP_UP_TO) - Math.max(was, reached)) * 0.14,
        ),
      CREEP_MS,
    )
    return () => clearInterval(creep)
  }, [reached, ready])
  const needle = ready ? 1 : Math.max(reached, crept)
  const [phase, setPhase] = useState<'loading' | 'leaving' | 'gone'>(ready ? 'gone' : 'loading')
  // the page itself showed the gauge until now (index.html): this one carries on the page's fade-in where it is,
  // instead of starting it again
  const [fadeDelay] = useState(() => `${SHOW_AFTER_MS - performance.now()}ms`)
  useLayoutEffect(() => document.getElementById('boot')?.remove(), [])

  useEffect(() => {
    if (!ready || phase !== 'loading') return
    // still invisible (a quick load: the time is counted from the page's opening), or no movement wanted: the
    // relief fades at once; else the needle lands on F first
    const quick = performance.now() < SHOW_AFTER_MS || reducedMotion()
    const leave = setTimeout(() => setPhase('leaving'), quick ? 0 : AT_F_MS)
    return () => clearTimeout(leave)
  }, [ready, phase])
  // the map shows from here: the stations come in with it
  useEffect(() => {
    if (phase !== 'loading') mapLoading.shown()
  }, [phase])
  useEffect(() => {
    if (phase !== 'leaving') return
    const gone = setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => clearTimeout(gone)
  }, [phase])

  if (phase === 'gone') return null
  return (
    <div
      className="map-loader"
      data-wide={wide || undefined}
      data-leaving={phase === 'leaving' || undefined}
      data-ready={ready || undefined}
      style={
        {
          '--cover-top': `${cover.top}px`,
          '--cover-bottom': `${cover.bottom}px`,
          '--cover-left': `${cover.left}px`,
        } as CSSProperties
      }
      aria-hidden
    >
      <svg
        className="gauge"
        style={{ animationDelay: fadeDelay }}
        viewBox="0 0 64 64"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="gauge-arc" d="M29.75 53.20A25 25 0 0 1 29.75 10.80" />
        {TICKS.map((at) => {
          // each mark lights up once the needle has passed it
          const turn = ((180 + angle(at)) * Math.PI) / 180
          const [x1, y1, x2, y2] = [
            43 + 19.8 * Math.cos(turn),
            32 + 19.8 * Math.sin(turn),
            43 + 16.6 * Math.cos(turn),
            32 + 16.6 * Math.sin(turn),
          ]
          return (
            <path
              key={at}
              className="gauge-tick"
              data-passed={needle >= at || undefined}
              d={`M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`}
            />
          )
        })}
        <path className="gauge-letter" d="M20.5 6.8H15.5v7.4M15.5 10.5h4" />
        <path className="gauge-letter" d="M20.5 49.8H15.5v7.4h5M15.5 53.5h4" />
        <g className="gauge-pump" transform="translate(46.5 49.5) scale(0.84)">
          <path d="M-4.200 5.500V-4.300c0-.8.600-1.400 1.400-1.400h3.400c.8 0 1.400.6 1.400 1.400V5.500M-5.400 5.500h8.600M-2.400-3.200h3v2.600h-3zM2 -.600h1.300c.7 0 1.200.5 1.200 1.200v2.300a1.300 1.300 0 0 0 2.600 0V-2.400L5 -4.600" />
        </g>
        <g className="gauge-needle" style={{ rotate: `${angle(needle)}deg` }}>
          <g className="gauge-needle-sway">
            <path d="M43 32H25.2" />
          </g>
        </g>
        <circle className="gauge-hub" cx="43" cy="32" r="3.4" />
      </svg>
    </div>
  )
}
