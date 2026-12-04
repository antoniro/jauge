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
/** The view the person chose themselves, kept between visits; until they choose, the window decides. */
const VIEW_KEY = 'jauge.view'
/** The cards are the view the column opens on when the window shows at least this many of them whole. */
const CARDS_FROM = 3

/**
 * How far the list's panel is rolled up under the column's head, in px, once it has unrolled `v` of the way: at 0
 * only the head shows (the cards stand on the map), at 1 the list goes down to the foot. `full` is the column's
 * height. The panel only slides: up inside a frame that cuts it at the top of the column, the list sliding down in it
 * as much, so that the list stays where it is and is only uncovered (styles/wide.css).
 */
const rolledUp = (full: number, v: number) => (EDGES === '3' ? 0 : (full - WIDE.head) * (1 - clamp(v, 0, 1.02)))

/**
 * PREVIEW ONLY, to be removed before merging: two ways of treating the column's top and bottom edges, to compare
 * (styles/wide.css, `data-edges`).
 *   - `?edges=1`: the head and the foot slip away while the stations scroll down, and come back on a scroll up, as a
 *     phone browser's bars do. The cards run to the window's top and bottom edges.
 *   - `?edges=3`: the column is one solid panel in both views; the head and the foot are its top and its bottom, and
 *     the cards scroll between them, on the panel.
 */
const EDGES: '1' | '3' =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('edges') === '3' ? '3' : '1'

/**
 * How much of what scrolls is under the head (`top`) and under the foot (`bottom`), past the room the head and the
 * foot take anyway: the cards and the rows go under them with the first treatment (the cards from the window's very
 * edges), not with the second (styles/wide.css).
 */
function underEdges(listed: boolean, head: number) {
  if (EDGES === '3') return { top: 0, bottom: 0 }
  return listed ? { top: head, bottom: WIDE.foot } : { top: WIDE.edge + head, bottom: WIDE.edge + WIDE.foot }
}

/** How far a scroll goes one way before the head and the foot follow: a scroll, not a twitch of the wheel. */
const TUCK_DOWN = 10
const TUCK_UP = 6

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
 * (`data-more`): the head and the foot show an edge then, and only then. With the first treatment of the edges, also
 * whether the head and the foot have slipped away (`data-tucked`): a scroll down sends them, a scroll up brings them
 * back, and so does reaching either end, the keyboard going into them, or the mouse at the window's top edge. Set by
 * hand on the column: scrolling draws nothing again.
 */
function useEdges(column: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>) {
  /** where the last scroll left the column, and how far it has gone one way since it last turned */
  const went = useRef({ at: 0, run: 0 })
  // after every drawing of the column: what it shows, and which view, may have changed
  useLayoutEffect(() => {
    const scroller = box.current
    const el = column.current
    if (!el) return
    if (!scroller) {
      el.removeAttribute('data-scrolled')
      el.removeAttribute('data-more')
      el.removeAttribute('data-tucked')
      return
    }
    const show = () => {
      el.removeAttribute('data-tucked')
      went.current.run = 0
    }
    went.current.at = scroller.scrollTop
    const mark = () => {
      const at = scroller.scrollTop
      const more = at + scroller.clientHeight < scroller.scrollHeight - 1
      el.toggleAttribute('data-scrolled', at > 1)
      el.toggleAttribute('data-more', more)
      if (EDGES !== '1') return
      const step = at - went.current.at
      went.current.at = at
      // at either end the head and the foot are there
      if (at < 4 || !more) return show()
      if (!step) return
      // a turn starts the count again
      const { run } = went.current
      went.current.run = Math.sign(step) === Math.sign(run) ? run + step : step
      if (went.current.run > TUCK_DOWN) el.setAttribute('data-tucked', '')
      else if (went.current.run < -TUCK_UP) show()
    }
    mark()
    scroller.addEventListener('scroll', mark, { passive: true })
    // details unfolding, rows coming and going: what is below changes without a scroll
    const grows = new ResizeObserver(mark)
    grows.observe(scroller)
    for (const child of scroller.children) grows.observe(child)
    // the keyboard going into the head or the foot, or the mouse up at the window's top edge, brings them back
    const into = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('.column-head, .column-foot, .column-reveal')) show()
    }
    el.addEventListener('focusin', into)
    el.addEventListener('pointerover', into)
    return () => {
      scroller.removeEventListener('scroll', mark)
      grows.disconnect()
      el.removeEventListener('focusin', into)
      el.removeEventListener('pointerover', into)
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
  const panel = useRef<HTMLElement>(null)
  const full = height - 2 * WIDE.edge
  /** a reference the person picked is named in the column's head, which grows a row for it */
  const picked = ranking?.referencePicked ? ranking.reference : null
  const head = WIDE.head + (picked ? WIDE.refRow : 0)
  /** where the panel rests in the view in use */
  const rolled = rolledUp(full, listed ? 1 : 0)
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
      const under = underEdges(false, head)
      const hidden = top + (card?.offsetHeight ?? 0) > cards.clientHeight - under.bottom - 24
      cards.scrollTop = hidden ? top - under.top - WIDE.railTop : 0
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
      play(roll, path, (v) => ({ transform: `translateY(${-rolledUp(full, v)}px)` })),
      play(rows, path, (v) => ({ transform: `translateY(${rolledUp(full, v)}px)` })),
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

  /** the stations the column shows, in its order: the arrow keys walk through them */
  const ids =
    shown.kind === 'overview'
      ? shown.stations.map((station) => station.id)
      : ranking
        ? (listed ? listedIn(ranking) : ranking.cards).map((ranked) => ranked.station.id)
        : []
  const escaped = activeId ? CSS.escape(activeId) : ''
  const under = underEdges(listed, head)
  useFollow({
    box: listed ? list : rail,
    selector: !activeId ? null : listed ? `[data-row="${escaped}"]` : `[data-slot="${escaped}"] > .station-card`,
    detailsSelector: listed ? '.row-more .unfold-inner' : '.card-more-inner',
    startSelector: shown.kind === 'overview' ? '.row-start .unfold-inner' : undefined,
    activeId,
    openId,
    place: activeId ? ids.indexOf(activeId) : -1,
    // what passes under the column's head and foot is not in view
    above: under.top + (listed ? 6 : WIDE.railTop),
    below: under.bottom + (listed ? 8 : WIDE.railBottom + 12),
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

      <aside
        ref={column}
        className="column"
        aria-label="Stations"
        data-view={view}
        data-edges={EDGES}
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
        {/* the cards, one above the other: they stand on the map, and pass beneath the column's head and foot */}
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
        {/* with the first treatment of the edges: the mouse up here brings the head back */}
        {EDGES === '1' && <div className="column-reveal" aria-hidden />}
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
