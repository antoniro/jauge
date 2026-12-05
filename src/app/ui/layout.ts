// What the phone layout and the wide layout share: what they are given, and the sizes the layout code and the
// styles must agree on. The sizes are written here only: the styles read them as CSS variables (`cssVariables`).
import type { Shown } from '../domain/looking'
import type { Screen } from '../state/screen'
import type { Settings } from '../state/settings'
import type { Actions } from '../state/useScreen'
import type { Controls } from './TopControls'

export interface LayoutProps {
  width: number
  height: number
  controls: Controls
  shown: Shown
  /** index of the card in front */
  front: number
  screen: Screen
  settings: Settings
  actions: Actions
  /** when the prices date from, if they are not current */
  outOfDateSince: number | null
}

/**
 * From this width on, the stations stand in a column beside the map (docs/adr/0010). Under it the window gets the
 * phone's layout: the column and the controls would leave too little of the map.
 */
export const WIDE_FROM = 1200
/** From this width on, the first-open screen is set in the middle of the window instead of across it. */
export const ROOMY_FROM = 900

/** A folded card. Every card is the same height when folded (its content sets it; styles/card.css). */
export const CARD_HEIGHT = 232

export const PHONE = {
  /** the top controls, one row: they stay visible above the open list */
  topControls: 66,
  /** what the map keeps clear under that row: a sign stands above its station (as WIDE.signRoom) */
  signRoom: 30,
  /** the list's head: all that shows of it when closed */
  listPeek: 80,
  /** between the list's head and the cards */
  railGap: 12,
  /** the width a card's content is set for: on a narrow phone the card keeps it as long as the screen allows */
  cardWidth: 326,
  /** the most there is beside the card in front, on each side, where its neighbour peeks in: a big phone shows a
   * clear slice of both neighbours (about 40 px) before its card starts to widen */
  cardSide: 50,
  /** the least there is beside the card in front, on a narrow phone */
  cardSideMin: 16,
  /** on a small tablet the card stops growing here, and more of its neighbours shows */
  cardMaxWidth: 400,
  /** left clear above an unfolded card */
  headroom: 30,
}

export const WIDE = {
  /** between the window's edges and what floats over the map */
  edge: 16,
  /** the row of controls at the top of the map; "Chercher ici" and short messages appear under it */
  controls: 76,
  /** what the map keeps clear under that row: a selected sign stands taller than the others */
  signRoom: 30,
  /** the column's head: the name and the two views, then the count */
  head: 76,
  /** what the head grows by while the person has picked a reference: the chip that names it, and lets it go */
  refRow: 40,
  /** the column's foot: where the prices come from */
  foot: 28,
  /** a folded card of the column (its content sets it; styles/card.css, styles/wide.css) */
  card: 221,
  /** between the head and the first card: its label stands on its top edge */
  railTop: 20,
  /** between two cards */
  railGap: 14,
  /** left clear between the last whole card and the foot */
  railBottom: 8,
  /** a row of the list (its content sets it; styles/list.css): what Page Up and Page Down count in */
  row: 113,
  /** the place search on the first-open screen: a panel in the middle of the window */
  sheetWidth: 400,
}

/**
 * How wide the column of stations is. A laptop gets the tight one; a big monitor a slightly wider one, never a
 * wide one: the map takes the rest.
 */
export function columnWidth(screenWidth: number) {
  return screenWidth < 1400 ? 356 : screenWidth < 1800 ? 380 : screenWidth < 2300 ? 400 : 420
}

/** How many folded cards the column shows whole, one above the other, between its head and its foot. */
export function cardsThatFit(screenHeight: number) {
  const room = screenHeight - 2 * WIDE.edge - WIDE.head - WIDE.railTop - WIDE.foot - WIDE.railBottom
  return Math.floor((room + WIDE.railGap) / (WIDE.card + WIDE.railGap))
}

/**
 * How wide a card of the phone's row is. The card in front sits in the middle of the screen, with the same room on
 * each side for the edge of its neighbour. From 358 to 426 px of screen the card is 326 px and the room varies
 * (16 to 50 px): the bigger the phone, the more of the neighbours shows. A wider screen keeps 50 px and widens the
 * card (330 px on a 430 px phone); a narrower one keeps 16 px and narrows it (288 px on a 320 px phone).
 */
export function phoneCardWidth(screenWidth: number) {
  const roomy = Math.max(PHONE.cardWidth, screenWidth - 2 * PHONE.cardSide)
  return Math.min(roomy, PHONE.cardMaxWidth, screenWidth - 2 * PHONE.cardSideMin)
}

const px = (value: number) => `${value}px`

export const cssVariables = {
  '--top-controls': px(PHONE.topControls),
  '--list-peek': px(PHONE.listPeek),
  '--wide-edge': px(WIDE.edge),
  '--wide-controls': px(WIDE.controls),
  '--column-head': px(WIDE.head),
  '--column-foot': px(WIDE.foot),
  '--rail-top': px(WIDE.railTop),
  '--rail-gap': px(WIDE.railGap),
  '--sheet-width': px(WIDE.sheetWidth),
} as React.CSSProperties

/** The one size of the wide layout that follows the window. */
export const wideVariables = (screenWidth: number) =>
  ({ '--column-width': px(columnWidth(screenWidth)) }) as React.CSSProperties

/** The least the price report of a wide screen keeps under it and around it, in px. */
const REPORT_AIR = 8

/**
 * How far from the bottom of the window the price report of a wide screen hangs: its bottom edge level with the
 * button that opened it, as long as it stays whole in the window, under the row of controls. A window too short
 * for both keeps it clear of the bottom edge.
 */
export function reportBottom(buttonBottom: number, panelHeight: number, screenHeight: number) {
  const level = screenHeight - buttonBottom - REPORT_AIR
  const highest = screenHeight - WIDE.controls - REPORT_AIR - panelHeight
  return Math.max(WIDE.edge, Math.min(level, highest))
}

interface Covering {
  /** the cards are showing */
  cards: boolean
  /** the list has something in it: its head shows */
  list: boolean
}

/**
 * How much of the map is covered on each side, so that the map can frame what it shows in the part left clear.
 * On a wide screen that part never changes: details open inside the column, and what opens from a control hangs
 * over the map without the map making room for it.
 */
export function mapCover(wideWidth: number | null, { cards, list }: Covering) {
  if (wideWidth != null) {
    return { top: WIDE.controls + WIDE.signRoom, bottom: WIDE.edge, left: WIDE.edge + columnWidth(wideWidth) }
  }
  const underCards = PHONE.listPeek + PHONE.railGap + CARD_HEIGHT
  return { top: PHONE.topControls + PHONE.signRoom, bottom: cards ? underCards : list ? PHONE.listPeek : 0, left: 0 }
}
