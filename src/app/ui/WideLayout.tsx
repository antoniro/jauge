// Wide screens (a computer): the stations stand in one column at the left, as cards one above the other ("Fiches")
// or as a list ("Liste"), and the map has the rest of the window (docs/adr/0010).
//   - A click on a station (its card, its row, its price on the map) selects it, and the map goes to it. Nothing
//     opens.
//   - A station's details open on purpose, from the round chevron button of its card or its row, or with Enter.
//     They unfold where the station is, in the column, and close from the same button, with Escape, or when
//     another station is selected.
//   - The place, the fill-up and the settings stay at the top of the map; what they open hangs under them, over
//     the map only. The map never moves because something opened or closed.
import { motion, useReducedMotion } from 'motion/react'
import type { RefObject } from 'react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RankingShown } from '../domain/looking'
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
import { RailDots } from './wide/RailDots'
import { ReferenceChip } from './wide/ReferenceChip'
import { MapHints } from './wide/MapHints'
import { Popover, ReportPopover } from './wide/Popover'
import { topIn, useFollow } from './wide/useFollow'
import { useSkippedSize } from './wide/useSkippedSize'
import { useStationKeys } from './wide/useStationKeys'
import type { View } from './wide/ViewSwitch'
import { ViewSwitch } from './wide/ViewSwitch'
import type { ColumnState } from './wide/viewMorph'
import { along, morphs, play, springPath, viewMorph } from './wide/viewMorph'
import { Wordmark } from './Wordmark'

/** How the list's panel unrolls from under the column's head, and rolls back up. */
const MORPH = { stiffness: 250, damping: 29, mass: 1 }
/** How the column's head grows a row for a picked reference, and shrinks back (styles/wide.css, `.column-head`). */
const HEAD_PACE = '0.24s cubic-bezier(0.25, 0.4, 0.2, 1)'
/** The view the person chose themselves, kept between visits; until they choose, the window decides. */
const VIEW_KEY = 'jauge.view'
/** The cards are the view the column opens on when the window shows at least this many of them whole. */
const CARDS_FROM = 3

/**
 * How far the list's panel is rolled up under the column's head, in px, once it has unrolled `v` of the way: at 0
 * only the head shows (the cards stand on the map), at 1 the list goes down to the foot. `full` is the column's
 * height, `head` the head's. The panel only slides: up inside a frame that cuts it at the top of the column, the list
 * sliding down in it as much, so that the list stays where it is and is only uncovered (styles/wide.css).
 */
const rolledUp = (full: number, head: number, v: number) => (full - head) * (1 - clamp(v, 0, 1.02))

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

/**
 * Whether stations have gone up under the column's head (`data-scrolled`) and wait down under its foot
 * (`data-more`): the head and the foot show an edge then, and only then. Set by hand on the column: scrolling draws
 * nothing again.
 */
function useEdges(column: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>) {
  // after every drawing of the column: what it shows, and which view, may have changed
  useLayoutEffect(() => {
    const scroller = box.current
    const el = column.current
    if (!el) return
    if (!scroller) {
      el.removeAttribute('data-scrolled')
      el.removeAttribute('data-more')
      return
    }
    const mark = () => {
      el.toggleAttribute('data-scrolled', scroller.scrollTop > 1)
      el.toggleAttribute('data-more', scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1)
    }
    mark()
    scroller.addEventListener('scroll', mark, { passive: true })
    // details unfolding, rows coming and going: what is below changes without a scroll
    const grows = new ResizeObserver(mark)
    grows.observe(scroller)
    for (const child of scroller.children) grows.observe(child)
    return () => {
      scroller.removeEventListener('scroll', mark)
      grows.disconnect()
    }
  })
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
  onTrip: () => void
  /** "Revoir la visite", in the settings */
  onReplay: () => void
}

export function WideLayout(props: WideProps) {
  const { height, controls, shown, front, screen, settings, actions, outOfDateSince } = props
  const { activeId, stations, towns, report, locating, onSettingsChange, onReplay } = props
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
  const panel = useRef<HTMLElement>(null)
  const full = height - 2 * WIDE.edge
  /** a reference the person picked is named in the column's head, which grows a row for it */
  const picked = ranking?.referencePicked ? ranking.reference : null
  const head = WIDE.head + (picked ? WIDE.refRow : 0)
  /** where the panel rests in the view in use */
  const rolled = rolledUp(full, head, listed ? 1 : 0)
  const was = useRef<ColumnState>({ view, ranked: ranking != null, detailsOpen: openId != null })
  const column = useRef<HTMLElement>(null)
  /**
   * The two views are turning into each other. Kept out of React's state, and the column's `data-morph` set by hand:
   * the copies go and the real cards or rows come back in the same frame (waiting for React to draw the column again
   * left it empty for a moment), and nothing is drawn again for it.
   */
  const morphing = useRef(false)
  const endMorph = useRef<(() => void) | null>(null)
  /** while it plays: how far it is (0 the cards, 1 the list), for a switch back to start from there */
  const reached = useRef<(() => number) | null>(null)
  useLayoutEffect(() => {
    const before = was.current
    was.current = { view, ranked: ranking != null, detailsOpen: openId != null }
    // only a change of view plays it: what else is on screen then is read as it is
    if (before.view === view) return
    const rows = list.current
    const cards = rail.current
    const copies = layer.current
    const box = column.current
    const roll = panel.current
    const from = reached.current?.() ?? (listed ? 0 : 1)
    endMorph.current?.()
    // the cards turn into rows, and back, only between the two views of a ranking (`morphs`)
    const plays = !still && morphs(before, { view, ranked: ranking != null }) && !!(rows && cards && copies && roll)
    // while it plays both views are laid out, to be measured (styles/wide.css): set before anything is read, so
    // that one layout does
    if (plays && box) {
      box.dataset.morph = ''
      morphing.current = true
    }
    // each view opens on the selected station: its row, or its card
    const find = (box: HTMLElement | null, name: string) =>
      activeId ? box?.querySelector<HTMLElement>(`[${name}="${CSS.escape(activeId)}"]`) : null
    if (listed && rows) {
      const top = find(rows, 'data-row')?.offsetTop ?? 0
      rows.scrollTop = top + WIDE.row > rows.clientHeight - 24 ? top - rows.clientHeight / 2 + WIDE.row / 2 : 0
    } else if (cards) {
      const card = find(cards, 'data-slot')?.querySelector<HTMLElement>('.station-card')
      const top = card ? topIn(cards, card) : 0
      const hidden = top + (card?.offsetHeight ?? 0) > cards.clientHeight - 24
      cards.scrollTop = hidden ? top - WIDE.railTop : 0
    }
    // (otherwise the panel is where its style puts it)
    if (!plays || !rows || !cards || !copies || !box || !roll) return
    const path = springPath(from, listed ? 1 : 0, MORPH)
    // the rows are measured where the list shows them (the panel and the list may already rest rolled up, for the
    // cards)
    const [panelAt, listAt] = [roll.style.transform, rows.style.transform]
    roll.style.transform = rows.style.transform = 'none'
    const copied = viewMorph(cards, rows, copies, path)
    roll.style.transform = panelAt
    rows.style.transform = listAt
    const playing = [
      ...copied,
      play(roll, path, (v) => ({ transform: `translateY(${-rolledUp(full, head, v)}px)` })),
      play(rows, path, (v) => ({ transform: `translateY(${rolledUp(full, head, v)}px)` })),
    ]
    // the cards going are skipped once measured: their copies play them. (The rows going stay: the panel rolls up
    // over them)
    if (listed) box.dataset.morph = 'list'
    const timed = playing[playing.length - 1]
    reached.current = () => along(path, Number(timed.currentTime ?? 0))
    endMorph.current = () => {
      for (const one of playing) one.cancel()
      copies.replaceChildren()
      delete box.dataset.morph
      morphing.current = false
      reached.current = null
      endMorph.current = null
    }
    timed.onfinish = () => endMorph.current?.()
  }, [view, listed, ranking, openId, still, activeId, full, head])

  // The head grows a row for a picked reference, or shrinks back, in the same view: the panel rolled up under it
  // follows it at its pace, so that nothing of it shows below the head, and the head is never without its shadow.
  // Set by hand, before anything is drawn: only this change slides it (a change of view moves it on its own)
  const headWas = useRef({ head, view })
  useLayoutEffect(() => {
    const before = headWas.current
    headWas.current = { head, view }
    const roll = panel.current
    if (!roll || still || listed || before.view !== view || before.head === head) return
    roll.style.transition = `transform ${HEAD_PACE}`
    const done = () => (roll.style.transition = '')
    const late = setTimeout(done, 400)
    return () => {
      clearTimeout(late)
      done()
    }
  }, [head, view, listed, still])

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
    selector: !activeId ? null : listed ? `[data-row="${escaped}"]` : `[data-slot="${escaped}"] > .station-card`,
    detailsSelector: listed ? '.row-more .unfold-inner' : '.card-more-inner',
    startSelector: shown.kind === 'overview' ? '.row-start .unfold-inner' : undefined,
    activeId,
    openId,
    place: activeId ? ids.indexOf(activeId) : -1,
    // the stations are cut along the head's and the foot's edges: what is in view is between them
    above: listed ? 6 : WIDE.railTop,
    below: listed ? 8 : WIDE.railBottom + 12,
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
  useLitFromMap(column)
  useEdges(column, listed ? list : rail)
  // the cards out of view are skipped, at the height of a card with its details closed (they are all as tall)
  useSkippedSize(rail, '--card-size', (slot) => !slot.querySelector('.station-card[data-open]'))
  const opener = (selector: string) => () => top.current?.querySelector<HTMLElement>(selector) ?? null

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
            <PlaceSearch
              onTrip={props.onTrip}
              towns={towns}
              locating={locating}
              onTown={actions.lookAtPlace}
              onMyPosition={actions.locate}
            />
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
              <Settings settings={settings} onChange={onSettingsChange} onFuel={controls.onFuel} onReplay={onReplay} />
            </Popover>
          </div>
        </div>
      </header>

      <aside
        ref={column}
        className="column"
        aria-label="Stations"
        data-view={view}
        style={{ '--column-head': `${head}px` } as React.CSSProperties}
      >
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
          {picked && <ReferenceChip reference={picked} onStation={actions.inspect} onDrop={actions.dropReference} />}
        </div>
        {/* the cards, one above the other: they stand on the map, between the column's head and foot, and are cut
            along their edges */}
        {ranking && (
          <div ref={rail} className="column-rail" role="group" aria-label="Les meilleures stations">
            <RailCards
              ranking={ranking}
              front={front}
              unfolded={screen.unfolded}
              settings={settings}
              actions={actions}
            />
          </div>
        )}
        {/* beside the cards, a dot for each, as under the phone's row: where the column is, and a way there */}
        {ranking && <RailDots ranking={ranking} front={front} rail={rail} onStation={actions.inspect} />}
        {/* under the head, the list's panel: it rolls up under the head when the cards show (`rolledUp`) */}
        <div className="column-roll">
          <section
            ref={panel}
            className="column-panel"
            style={{ transform: rolled ? `translateY(${-rolled}px)` : undefined }}
          >
            <motion.div
              ref={list}
              className="column-list"
              style={{ transform: rolled ? `translateY(${rolled}px)` : undefined }}
              layoutScroll
            >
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
          </section>
        </div>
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

interface RailProps {
  ranking: RankingShown
  front: number
  unfolded: boolean
  settings: LayoutProps['settings']
  actions: LayoutProps['actions']
}

/**
 * The cards of the column, one above the other. Drawn again only when what they show changes: not when the column
 * switches between its two views, which would cost the switch its first frames.
 */
const RailCards = memo(function RailCards({ ranking, front, unfolded, settings, actions }: RailProps) {
  return ranking.cards.map((ranked, i) => {
    const { id } = ranked.station
    const rank = ranking.list.findIndex((listed) => listed.station.id === id) + 1
    return (
      <div
        key={id}
        className="column-slot"
        data-slot={id}
        // its price on the map lights up with the card, as with its row
        onMouseEnter={() => pointed.set({ id, from: 'column' })}
        onMouseLeave={() => pointed.set(null)}
        // the keyboard on a card points at its station, as the mouse does (and as on a row)
        onFocus={(e) => e.target.matches('.station-card:focus-visible') && pointed.set({ id, from: 'column' })}
        onBlur={(e) => e.target.matches('.station-card') && pointed.set(null)}
      >
        <StationCard
          ranked={ranked}
          front={i === front}
          unfolded={unfolded}
          settings={settings}
          shown={ranking}
          actions={actions}
          column={{
            rank: rank || undefined,
            onStation: actions.inspect,
            onDetails: actions.toggleDetails,
          }}
        />
      </div>
    )
  })
})
