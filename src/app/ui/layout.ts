// What the phone layout and the wide layout share: what they are given, and the sizes the layout code and the
// styles must agree on. The sizes are written here only: the styles read them as CSS variables (`cssVariables`).
import type { ReactNode } from 'react'
import type { Shown } from '../domain/looking'
import type { Screen } from '../state/screen'
import type { Settings } from '../state/settings'
import type { Actions } from '../state/useScreen'
import type { Controls } from './TopControls'

export interface LayoutProps {
  height: number
  dark: boolean
  controls: Controls
  shown: Shown
  /** index of the card in front */
  front: number
  screen: Screen
  settings: Settings
  actions: Actions
  /** when the prices date from, if they are not current */
  staleSince: number | null
  /** the station list, the same rows in both layouts */
  list: ReactNode
}

/** From this width on, the list sits beside the map instead of under it. */
export const WIDE_FROM = 900

/** A folded card. Every card is the same height when folded (its content sets it; styles/card.css). */
export const CARD_HEIGHT = 232

export const PHONE = {
  /** the top controls: they stay visible above the open list */
  topControls: 108,
  /** the list's head: all that shows of it when closed */
  listPeek: 80,
  /** between the list's head and the cards */
  railGap: 12,
  cardWidth: 326,
  cardGap: 10,
  /** left clear above an unfolded card */
  headroom: 30,
}

export const WIDE = {
  panelWidth: 420,
  /** the strip at the top of the map where "Chercher ici" and short messages appear */
  topStrip: 70,
  /** between the panel and what sits beside it on the map */
  gap: 24,
  cardWidth: 360,
  /** under the docked card */
  dockBottom: 28,
  /** a sheet opens as a second panel beside the list */
  sheetGap: 12,
  sheetWidth: 400,
  /** left clear above an unfolded card */
  headroom: 36,
}

const px = (value: number) => `${value}px`

export const cssVariables = {
  '--top-controls': px(PHONE.topControls),
  '--list-peek': px(PHONE.listPeek),
  '--card-width': px(PHONE.cardWidth),
  '--card-gap': px(PHONE.cardGap),
  '--panel-width': px(WIDE.panelWidth),
  '--panel-gap': px(WIDE.gap),
  '--docked-card-width': px(WIDE.cardWidth),
  '--dock-bottom': px(WIDE.dockBottom),
  '--sheet-gap': px(WIDE.sheetGap),
  '--sheet-width': px(WIDE.sheetWidth),
} as React.CSSProperties

interface Covering {
  /** the cards are showing */
  cards: boolean
  /** the list has something in it (on a phone, its head shows) */
  list: boolean
  /** the card in front shows its details */
  unfolded: boolean
  /** a sheet is open */
  sheet: boolean
}

/** How much of the map is covered on each side, so that the map can frame what it shows in the part left clear. */
export function mapCover(wide: boolean, { cards, list, unfolded, sheet }: Covering) {
  if (!wide) {
    const underCards = PHONE.listPeek + PHONE.railGap + CARD_HEIGHT
    return { top: PHONE.topControls, bottom: cards ? underCards : list ? PHONE.listPeek : 0, left: 0 }
  }
  const besidePanel = WIDE.panelWidth + WIDE.gap
  let left = WIDE.panelWidth
  if (sheet) left += WIDE.sheetGap + WIDE.sheetWidth
  // unfolded, the docked card is as tall as the map: it covers a column instead of a corner
  else if (cards && unfolded) left = besidePanel + WIDE.cardWidth
  return { top: WIDE.topStrip, bottom: cards && !unfolded ? WIDE.dockBottom + CARD_HEIGHT : 0, left }
}
