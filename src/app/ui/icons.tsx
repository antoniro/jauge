// The app's icons, from Lucide (https://lucide.dev, ISC licence), all set the same way: rounded 1.7 px strokes
// in the text colour, at 18 px or 16 px (DESIGN.md, Icons). The rest of the app only knows the names below,
// which say what an icon is for here. The car drawings of the settings are in Settings.tsx.
import type { LucideIcon, LucideProps } from 'lucide-react'
import {
  Check,
  ChevronDown,
  Flag,
  Fuel,
  List,
  LocateFixed,
  Map as MapSheet,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'

/** A Lucide icon at one of our sizes; the stroke stays 1.7 px whatever the size. */
const icon = (Icon: LucideIcon, size: number, more?: LucideProps) =>
  function AppIcon() {
    return <Icon size={size} strokeWidth={1.7} absoluteStrokeWidth aria-hidden {...more} />
  }

export const IconClose = icon(X, 18)
export const IconSearch = icon(Search, 18)
export const IconGear = icon(SlidersHorizontal, 18)
export const IconPinMark = icon(MapPin, 18)
export const IconMinus = icon(Minus, 18)
export const IconPlus = icon(Plus, 18)
export const IconCheck = icon(Check, 18)
export const IconFlag = icon(Flag, 16)
export const IconBack = icon(Undo2, 14)
export const IconDown = icon(ChevronDown, 12)

export const IconPump = icon(Fuel, 16)
export const IconPin = icon(MapPin, 16)
export const IconMinusSmall = icon(Minus, 16)
export const IconPlusSmall = icon(Plus, 16)
export const IconList = icon(List, 16)
export const IconMap = icon(MapSheet, 16)
export const IconLocate = icon(LocateFixed, 16)
export const IconCheckSmall = icon(Check, 16)
export const IconCloseSmall = icon(X, 12)
/** "Y aller": the one solid icon, like the arrow of a maps app. */
export const IconGo = icon(Navigation, 16, { fill: 'currentColor' })
/** A road warning sign: the one icon with a colour of its own (DESIGN.md, Jaune panneau). */
export const IconWarning = icon(TriangleAlert, 16, { fill: 'var(--warning)', stroke: 'var(--on-warning)' })
