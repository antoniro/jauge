// Wide screens (a computer): the stations stand in one column at the left, as cards one above the other ("Fiches")
// or as a list ("Liste"), and the map has the rest of the window (docs/adr/0010).
//   - A click on a station (its card, its row, its price on the map) selects it, and the map goes to it. Nothing
//     opens.
//   - A station's details open on purpose, from the round chevron button of its card or its row, or with Enter.
//     They unfold where the station is, in the column, and close from the same button, with Escape, or when
//     another station is selected.
//   - The place, the fill-up and the settings stay at the top of the map; what they open hangs under them, over
//     the map only. The map never moves because something opened or closed.
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import type { AnimationPlaybackControls } from 'motion/react'
import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Town } from '../domain/places'
import type { Station } from '../domain/station'
import type { Reported } from '../state/screen'
import { keep, recall } from '../state/kept'
import { pointed } from '../state/pointed'
import type { ChangeSettings } from '../state/settings'
import { clamp } from './clamp'
import { FuelChip } from './FuelChip'
import type { LayoutProps } from './layout'
import { WIDE, cardsThatFit } from './layout'
import { PlaceSearch } from './PlaceSearch'
import { listedIn } from './rows'
import { ReportPrice } from './ReportPrice'
import { Settings } from './Settings'
import { SourceLine } from './SourceLine'
import { StationCard } from './StationCard'
import { StationCount } from './StationList'
import { PlaceChip, SettingsButton } from './TopControls'
import { ColumnList } from './wide/ColumnList'
import { MapHints } from './wide/MapHints'
import { Popover, ReportPopover } from './wide/Popover'
import { useFollow } from './wide/useFollow'
import { useStationKeys } from './wide/useStationKeys'
import type { View } from './wide/ViewSwitch'
import { ViewSwitch } from './wide/ViewSwitch'
import type { ColumnState } from './wide/viewMorph'
import { morphs, viewMorph } from './wide/viewMorph'
import { Wordmark } from './Wordmark'

/** How the list's panel unrolls from under the column's head, and rolls back up. */
const MORPH = { type: 'spring', stiffness: 250, damping: 29, mass: 1 } as const
/** The view the person chose themselves, kept between visits; until they choose, the window decides. */
const VIEW_KEY = 'jauge.view'
/** The cards are the view the column opens on when the window shows at least this many of them whole. */
const CARDS_FROM = 3

function chosenView(): View | null {
  const kept = recall<unknown>(VIEW_KEY)
  return kept === 'cards' || kept === 'list' ? kept : null
}

/**
 * The station whose price the mouse is on, on the map, lights up in the column: its row and its card carry
 * `data-hover` meanwhile. Set by hand: the mouse crosses many prices, and nothing else needs drawing again.
 */
function useLitFromMap(column: RefObject<HTMLElement | null>) {
  useEffect(
    () =>
      pointed.subscribe(() => {
        const on = pointed.get()
        const id = on?.from === 'map' ? CSS.escape(on.id) : null
        for (const lit of column.current?.querySelectorAll('[data-hover]') ?? []) lit.removeAttribute('data-hover')
        if (!id) return
        for (const el of column.current?.querySelectorAll(`[data-row="${id}"], [data-slot="${id}"]`) ?? [])
          el.setAttribute('data-hover', '')
      }),
    [column],
  )
}

export interface WideProps extends LayoutProps {
  /** the selected station: the card in front, or the station looked at in the overview of a place */
  activeId: string | null
  /** every station, listed or not: any price on the map can be pointed at */
  stations: Station[]
  towns: Town[]
  /** the station the open price report is about */
  report: Reported | null
  locating: boolean
  onSettingsChange: ChangeSettings
}

export function WideLayout(props: WideProps) {
  const { height, controls, shown, front, screen, settings, actions, outOfDateSince } = props
  const { activeId, stations, towns, report, locating, onSettingsChange } = props
  const still = useReducedMotion() ?? false
  const ranking = shown.kind === 'ranking' ? shown : null
  const { sheet } = screen
  /** the station whose details are open, if any */
  const openId = screen.unfolded ? activeId : null

  // ---------- the cards, or the same stations as a list ----------
  const [chosen, setChosen] = useState(chosenView)
  const wanted: View = chosen ?? (cardsThatFit(height) >= CARDS_FROM ? 'cards' : 'list')
  const choose = (next: View) => {
    keep(VIEW_KEY, next)
    setChosen(next)
    // details belong to the card or the row they are open in: they close with it
    if (next !== wanted) actions.fold()
  }
  // only what is ranked has cards; with nothing to list, all there is of the column is its head and its foot
  const listed = shown.kind !== 'nothing' && (!ranking || wanted === 'list')
  const view: ColumnState['view'] = listed ? 'list' : ranking ? 'cards' : 'none'

  const list = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  /** how far the list's panel has unrolled: 0 = only the head (the cards stand on the map), 1 = down to the foot */
  const unrolled = useMotionValue(listed ? 1 : 0)
  const full = height - 2 * WIDE.edge
  const panelHeight = useTransform(unrolled, (v) => WIDE.head + (full - WIDE.head) * clamp(v, 0, 1.02))
  const was = useRef<ColumnState>({ view, ranked: ranking != null, detailsOpen: openId != null })
  const playing = useRef<AnimationPlaybackControls | null>(null)
  const [morphing, setMorphing] = useState(false)
  useLayoutEffect(() => {
    const before = was.current
    was.current = { view, ranked: ranking != null, detailsOpen: openId != null }
    // only a change of view plays it: what else is on screen then is read as it is
    if (before.view === view) return
    const rows = list.current
    const cards = rail.current
    const copies = layer.current
    playing.current?.stop()
    const done = () => {
      copies?.replaceChildren()
      rows?.style.removeProperty('--rows-in')
      setMorphing(false)
    }
    // each view opens on the selected station: its row, or its card
    const find = (box: HTMLElement | null, name: string) =>
      activeId ? box?.querySelector<HTMLElement>(`[${name}="${CSS.escape(activeId)}"]`) : null
    if (listed && rows) {
      const top = find(rows, 'data-row')?.offsetTop ?? 0
      rows.scrollTop = top + WIDE.row > rows.clientHeight - 24 ? top - rows.clientHeight / 2 + WIDE.row / 2 : 0
    } else if (cards) {
      const card = find(cards, 'data-slot')
      const top = card?.offsetTop ?? 0
      const hidden = top + (card?.offsetHeight ?? 0) > cards.clientHeight - 24
      cards.scrollTop = hidden ? top - WIDE.head - WIDE.railTop : 0
    }
    // the cards turn into rows, and back, only between the two views of a ranking (`morphs`)
    if (still || !morphs(before, { view, ranked: ranking != null }) || !rows || !cards || !copies) {
      unrolled.jump(listed ? 1 : 0)
      return done()
    }
    copies.replaceChildren()
    const draw = viewMorph(cards, rows, copies)
    setMorphing(true)
    draw(unrolled.get())
    playing.current = animate(unrolled, listed ? 1 : 0, { ...MORPH, onUpdate: draw, onComplete: done })
  }, [view, listed, ranking, openId, unrolled, still, activeId])

  /** the stations the column shows, in its order: the arrow keys walk through them */
  const ids =
    shown.kind === 'overview'
      ? shown.stations.map((station) => station.id)
      : ranking
        ? (listed ? listedIn(ranking) : ranking.cards).map((ranked) => ranked.station.id)
        : []
  const escaped = activeId ? CSS.escape(activeId) : ''
  useFollow({
    box: listed ? list : rail,
    selector: !activeId ? null : listed ? `[data-row="${escaped}"]` : `[data-slot="${escaped}"]`,
    detailsSelector: listed ? '.row-more .unfold-inner' : '.card-more-inner',
    startSelector: shown.kind === 'overview' ? '.row-start .unfold-inner' : undefined,
    activeId,
    openId,
    place: activeId ? ids.indexOf(activeId) : -1,
    // the cards pass under the column's head, so "in view" is the part under it
    above: listed ? 6 : WIDE.head + WIDE.railTop,
    below: listed ? 8 : WIDE.railBottom + 8,
    still,
    paused: morphing,
  })
  useStationKeys({
    ids,
    activeId,
    onStation: actions.inspect,
    onDetails: actions.toggleDetails,
    onPlace: () => actions.openSheet('place'),
  })

  const top = useRef<HTMLElement>(null)
  const column = useRef<HTMLElement>(null)
  useLitFromMap(column)
  const opener = (selector: string) => () => top.current?.querySelector<HTMLElement>(selector) ?? null
  const rankOf = (id: string) => (ranking ? ranking.list.findIndex((ranked) => ranked.station.id === id) + 1 : 0)

  return (
    <>
      {/* first in the page: the keyboard reaches the controls, then the stations, then the map */}
      <header ref={top} className="wide-controls">
        <div className="popover-anchor">
          <PlaceChip {...controls} onPlace={() => (sheet === 'place' ? actions.closeSheet() : controls.onPlace())} />
          {/* on the first-open screen the place search is a panel in the middle of the window instead (MainScreen) */}
          <Popover
            open={sheet === 'place' && !screen.welcome}
            onClose={actions.closeSheet}
            label="Choisir un endroit"
            kind="place"
            opener={opener('.place-chip')}
            closesAway
          >
            <PlaceSearch towns={towns} locating={locating} onTown={actions.lookAtPlace} onMyPosition={actions.locate} />
          </Popover>
        </div>
        <div className="wide-controls-end">
          {/* the fill-up's menu and the settings never hang one over the other: one opens, the other closes */}
          <FuelChip
            fuel={controls.fuel}
            litres={controls.fillLitres}
            onFuel={controls.onFuel}
            onLitres={controls.onLitres}
            onOpen={actions.closeSheet}
          />
          <div className="popover-anchor">
            <SettingsButton
              {...controls}
              onSettings={() => (sheet === 'settings' ? actions.closeSheet() : controls.onSettings())}
            />
            <Popover
              open={sheet === 'settings'}
              onClose={actions.closeSheet}
              label="Réglages"
              kind="settings"
              opener={opener('.settings-button')}
            >
              <Settings settings={settings} onChange={onSettingsChange} onFuel={controls.onFuel} />
            </Popover>
          </div>
        </div>
      </header>

      <aside ref={column} className="column" aria-label="Stations" data-view={view} data-morph={morphing || undefined}>
        {/* first in the column: the keyboard reaches the two views before the stations they show */}
        <div className="column-head">
          <div>
            <Wordmark />
            {/* only what is ranked can be shown as cards */}
            {ranking && <ViewSwitch view={wanted} onChange={choose} />}
          </div>
          {shown.kind !== 'nothing' && (
            <p className="column-count">
              <StationCount shown={shown} />
            </p>
          )}
        </div>
        {/* the cards, one above the other: they stand on the map, and pass beneath the column's head and foot */}
        {ranking && (
          <div ref={rail} className="column-rail" role="group" inert={listed} aria-label="Les meilleures stations">
            {ranking.cards.map((ranked, i) => {
              const { id } = ranked.station
              return (
                <div
                  key={id}
                  className="column-slot"
                  data-slot={id}
                  // its price on the map lights up with the card, as with its row
                  onMouseEnter={() => pointed.set({ id, from: 'column' })}
                  onMouseLeave={() => pointed.set(null)}
                  // the keyboard on a card points at its station, as the mouse does (and as on a row)
                  onFocus={(e) =>
                    e.target.matches('.station-card:focus-visible') && pointed.set({ id, from: 'column' })
                  }
                  onBlur={(e) => e.target.matches('.station-card') && pointed.set(null)}
                >
                  <StationCard
                    ranked={ranked}
                    front={i === front}
                    unfolded={screen.unfolded}
                    settings={settings}
                    shown={ranking}
                    actions={actions}
                    column={{
                      rank: rankOf(id) || undefined,
                      onStation: actions.inspect,
                      onDetails: actions.toggleDetails,
                    }}
                  />
                </div>
              )
            })}
          </div>
        )}
        {/* under the head, the list's panel: it rolls up under the head when the cards show */}
        <motion.section className="column-panel" style={{ height: panelHeight }}>
          <motion.div ref={list} className="column-list" inert={!listed} layoutScroll>
            <ColumnList
              shown={shown}
              settings={settings}
              actions={actions}
              activeId={activeId}
              openId={openId}
              onStation={actions.inspect}
              onDetails={actions.toggleDetails}
            />
          </motion.div>
        </motion.section>
        {/* the copies that play the cards turning into rows (viewMorph): over the panel, under the head */}
        <div ref={layer} className="column-morph" aria-hidden inert />
        <SourceLine className="column-foot" outOfDateSince={outOfDateSince} />
      </aside>

      <MapHints shown={shown} stations={stations} fuel={settings.fuel} />
      <ReportPopover
        open={report != null}
        onClose={actions.closeSheet}
        // the button in the view in use: the other view keeps its own, out of sight
        opener={() =>
          (listed ? list : rail).current?.querySelector<HTMLElement>('[data-open] [data-action="report"]') ?? null
        }
      >
        {report && <ReportPrice fuel={settings.fuel} ranked={report} />}
      </ReportPopover>
    </>
  )
}
