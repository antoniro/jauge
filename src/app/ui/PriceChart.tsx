// The price chart of an unfolded card: what a station charged for one fuel over the last 7 or 30 days.
// A smooth line: flat while the price holds, a soft ramp at each change, the area fading out underneath, a bold dot
// for "now". Every change shows, several in one day included. Slide along it to read the price at any moment.
import { useContext, useEffect, useId, useState } from 'react'
import { loadHistory } from '../data/source'
import { fmtPrice } from '../domain/format'
import type { Change } from '../domain/history'
import { priceAt, priceLine } from '../domain/history'
import type { Fuel, Station } from '../domain/station'
import { PricesAt } from '../state/pricesAt'
import { linePath } from './chartLine'
import { clamp } from './clamp'
import { WIDE_FROM } from './layout'
import { Segmented } from './Segmented'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** Loaded once, enough for the longest period. */
const LOADED_DAYS = 31

// the drawing, in the units of the SVG's viewBox; the plot is taller on a computer with a tall window
const WIDTH = 300
const PLOT = { left: 3, top: 10, width: 258 }
const PLOT_HEIGHT = { usual: 80, tall: 120 }
const RIGHT = PLOT.left + PLOT.width
/** under the plot: the day labels, then the drawing's foot */
const LABELS_BELOW = 22
const FOOT_BELOW = 28
/** A window this big gets the computer layout and room for a taller chart (`WIDE_FROM`, ui/layout.ts). */
const TALL_WINDOW = `(min-width: ${WIDE_FROM}px) and (min-height: 900px)`

/** The window is a computer's and tall enough for the taller chart; follows it as it is resized. */
function useTallWindow() {
  const [tall, setTall] = useState(() => matchMedia(TALL_WINDOW).matches)
  useEffect(() => {
    const query = matchMedia(TALL_WINDOW)
    const follow = () => setTall(query.matches)
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  }, [])
  return tall
}
/** Half the width of a change's ramp: narrower when a month has to fit. */
const RAMP = { week: 7, month: 3.2 }

const weekday = new Intl.DateTimeFormat('fr-CA', { weekday: 'short' })
const dayMonth = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' })
const weekdayHour = new Intl.DateTimeFormat('fr-CA', { weekday: 'short', hour: 'numeric' })
const dayMonthHour = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', hour: 'numeric' })

function startOfDay(t: number) {
  const day = new Date(t)
  day.setHours(0, 0, 0, 0)
  return day.getTime()
}

/**
 * What is said beside the period switch: how young the history is, or how long the price has held, from its last
 * change to when the prices on screen date from (`asOf`), as the mark of a stale price counts, so the two agree.
 */
function caption(knownFrom: number | undefined, lastChange: number | undefined, from: number, asOf: number) {
  if (knownFrom == null || lastChange == null) return ''
  if (knownFrom > from) return `depuis le ${dayMonth.format(knownFrom)}`
  const ago = Math.max(0, asOf - lastChange)
  if (ago < HOUR) return `changé il y a ${Math.max(1, Math.round(ago / MINUTE))} min`
  if (ago < DAY) return `changé il y a ${Math.round(ago / HOUR)} h`
  const days = Math.floor(ago / DAY)
  return `inchangé depuis ${days} ${days > 1 ? 'jours' : 'jour'}`
}

interface Props {
  station: Station
  fuel: Fuel
  /** the chart can be seen: its history is only downloaded then */
  inView: boolean
}

export function PriceChart({ station, fuel, inView }: Props) {
  const price = station.prices[fuel]!
  const gradient = useId()
  const [days, setDays] = useState(7)
  const [now] = useState(() => Date.now())
  const [changes, setChanges] = useState<Change[] | null>(null)
  /** the moment under the finger, while sliding along the line */
  const [reading, setReading] = useState<number | null>(null)

  const pricesAt = useContext(PricesAt)
  const plotHeight = useTallWindow() ? PLOT_HEIGHT.tall : PLOT_HEIGHT.usual
  const bottom = PLOT.top + plotHeight
  const height = bottom + FOOT_BELOW
  const labelsY = bottom + LABELS_BELOW

  const today = startOfDay(now)
  const loaded = changes != null
  useEffect(() => {
    if (!inView || loaded) return
    let wanted = true
    loadHistory(station, fuel, today - LOADED_DAYS * DAY, now).then((history) => wanted && setChanges(history))
    return () => {
      wanted = false
    }
  }, [inView, loaded, station, fuel, today, now])

  // the time axis: whole days, ending with today
  const from = today - (days - 1) * DAY
  const to = today + DAY
  const line = priceLine(changes ?? [], from, now)
  const known = line.length > 0
  const prices = known ? line.map((step) => step.price) : [price]
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  const room = Math.max((high - low) * 0.18, 0.6) // air above the highest price and under the lowest
  const x = (t: number) => PLOT.left + ((t - from) / (to - from)) * PLOT.width
  const y = (p: number) => PLOT.top + (1 - (p - low + room) / (high - low + 2 * room)) * plotHeight

  const startX = x(known ? line[0].at : now)
  const path = linePath(
    line.map((step) => ({ x: x(step.at), y: y(step.price) })),
    x(now),
    days > 7 ? RAMP.month : RAMP.week,
  )
  const changeCount = Math.max(0, line.length - 1)
  const dayStarts = Array.from({ length: days }, (_, i) => from + i * DAY)
  const dot = reading ?? now

  const read = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!known) return
    const box = e.currentTarget.getBoundingClientRect()
    const chartX = ((e.clientX - box.left) / box.width) * WIDTH
    const t = from + ((chartX - PLOT.left) / PLOT.width) * (to - from)
    setReading(clamp(t, line[0].at, now))
  }
  const stopReading = () => setReading(null)

  return (
    <section className="price-chart" aria-label="Historique du prix">
      <div className="price-chart-head">
        <Segmented
          label="Période"
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: '7 jours' },
            { value: 30, label: '30 jours' },
          ]}
        />
        <p aria-live="off">
          {reading == null ? (
            caption(
              line[0]?.at,
              // the posted price's own change, as for the stale mark; the history's when it has none
              station.changedAt[fuel] ?? changes?.findLast((change) => change.price != null)?.at,
              from,
              pricesAt || now,
            )
          ) : (
            <>
              <b>{fmtPrice(priceAt(line, reading) ?? price)}</b>{' '}
              {(days > 7 ? dayMonthHour : weekdayHour).format(reading)}
            </>
          )}
        </p>
      </div>
      <svg
        className="price-chart-line"
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Prix des ${days} derniers jours : de ${fmtPrice(low)} à ${fmtPrice(high)} cents le litre, ${changeCount} ${changeCount > 1 ? 'changements' : 'changement'}`}
        onPointerDown={read}
        onPointerMove={read}
        onPointerLeave={stopReading}
        onPointerUp={(e) => {
          // a finger lifts and the reading ends; a mouse keeps reading while it hovers
          if (e.pointerType !== 'mouse') stopReading()
        }}
      >
        {dayStarts.map(
          (t, i) =>
            i > 0 &&
            (days === 7 || i % 7 === 0) && (
              <path key={t} className="day" d={`M${x(t).toFixed(1)} ${PLOT.top - 4}V${bottom}`} />
            ),
        )}
        <path className="level" d={`M${PLOT.left} ${y(high).toFixed(1)}H${RIGHT}`} />
        <text className="val" x={WIDTH - 2} y={y(high) + 4.5} textAnchor="end">
          {fmtPrice(high)}
        </text>
        {high !== low && (
          <>
            <path className="level" d={`M${PLOT.left} ${y(low).toFixed(1)}H${RIGHT}`} />
            <text className="val" x={WIDTH - 2} y={y(low) + 4.5} textAnchor="end">
              {fmtPrice(low)}
            </text>
          </>
        )}
        <defs>
          <linearGradient id={`${gradient}area`} x1="0" y1={PLOT.top} x2="0" y2={bottom} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--ink)" stopOpacity=".2" />
            <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
          </linearGradient>
          {/* the line is fainter in the past */}
          <linearGradient
            id={`${gradient}line`}
            x1={startX}
            y1="0"
            x2={Math.max(x(now), startX + 1)}
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="var(--ink)" stopOpacity=".3" />
            <stop offset=".7" stopColor="var(--ink)" stopOpacity="1" />
          </linearGradient>
        </defs>
        {known && (
          <>
            <path className="area" d={`${path}V${bottom}H${startX.toFixed(1)}Z`} fill={`url(#${gradient}area)`} />
            {/* keyed so the line draws itself again when the period changes */}
            <path
              key={`${days}${line[0].at}`}
              className="step"
              d={path}
              pathLength={1}
              stroke={`url(#${gradient}line)`}
            />
          </>
        )}
        {reading != null && <path className="cursor" d={`M${x(reading).toFixed(1)} ${PLOT.top - 4}V${bottom}`} />}
        <circle className="now" cx={x(dot)} cy={y(priceAt(line, dot) ?? price)} r="5.5" />
        {days === 7
          ? dayStarts.map((t, i) => (
              <text
                key={t}
                x={x(t + DAY / 2)}
                y={labelsY}
                textAnchor="middle"
                className={i === 6 ? 'today' : undefined}
              >
                {i === 6 ? 'auj.' : weekday.format(t).replace('.', '')}
              </text>
            ))
          : dayStarts.map((t, i) =>
              i === days - 1 ? (
                <text key={t} x={RIGHT} y={labelsY} textAnchor="end" className="today">
                  auj.
                </text>
              ) : i % 7 === 0 && i < 28 ? (
                <text key={t} x={x(t) + 2} y={labelsY}>
                  {dayMonth.format(t)}
                </text>
              ) : null,
            )}
      </svg>
    </section>
  )
}
