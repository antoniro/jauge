// The app's icons, from Lucide (https://lucide.dev, ISC licence), all set the same way: rounded 1.7 px strokes
// in the text colour, at 18 px or 16 px (DESIGN.md, Icons). The rest of the app only knows the names below,
// which say what an icon is for here. Two vehicles come from Tabler (https://tabler.io/icons, MIT licence),
// which draws in the same style: Lucide has one car seen from the side, and no SUV.
import type { Icon as TablerIcon } from '@tabler/icons-react'
import { IconCar as TablerCar, IconCarSuv as TablerSuv } from '@tabler/icons-react'
import type { LucideIcon, LucideProps } from 'lucide-react'
import {
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Flag,
  Fuel,
  GalleryVertical,
  Info,
  List,
  LocateFixed,
  Map as MapSheet,
  MapPin,
  Minus,
  Navigation,
  Pin,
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
/** "Ma référence": a pin stuck in, apart from the map pin of "Partir d'ici" */
export const IconReference = icon(Pin, 18)
export const IconMinus = icon(Minus, 18)
export const IconPlus = icon(Plus, 18)
export const IconCheck = icon(Check, 18)
export const IconFlag = icon(Flag, 16)
export const IconBack = icon(Undo2, 14)
export const IconDown = icon(ChevronDown, 12)
/** On the round map button that brings the map back to the person; its styles fill it in once the map is on them. */
export const IconRecentre = icon(LocateFixed, 18)

export const IconPump = icon(Fuel, 16)
export const IconPin = icon(MapPin, 16)
export const IconList = icon(List, 16)
export const IconMap = icon(MapSheet, 16)
/** The stations as cards one above the other: the second view of a wide screen's column. */
export const IconCards = icon(GalleryVertical, 16)
export const IconLocate = icon(LocateFixed, 16)
export const IconCheckSmall = icon(Check, 16)
export const IconCloseSmall = icon(X, 12)
/** At the end of a row that leads to another station's card. */
export const IconRight = icon(ChevronRight, 16)
/** a stale price: how long it has not changed */
export const IconClock = icon(Clock, 12)
export const IconInfo = icon(Info, 16)
/**
 * The vehicles of the settings: three shapes, each larger than the one before, so that small, medium and large
 * read at a glance. They are the buttons' whole content.
 */
/** A Tabler icon set like ours. Its stroke grows with its size, so it is scaled back to 1.7 px. */
const tablerIcon = (Icon: TablerIcon, size: number) =>
  function AppIcon() {
    return <Icon size={size} stroke={(1.7 * 24) / size} aria-hidden />
  }
export const IconCarSmall = tablerIcon(TablerCar, 28)
export const IconCar = icon(Car, 40)
export const IconSuv = tablerIcon(TablerSuv, 50)

/**
 * An icon drawn inside a brand badge (BrandBadge), whose square is 40 units wide: half the badge wide, in its middle.
 * The stroke stays 1.7 px whatever the badge's size, 1.4 px in the smallest badges.
 */
const badgeIcon = (Icon: LucideIcon) =>
  function BadgeIcon({ badge }: { badge: number }) {
    const side = 20
    const stroke = badge < 26 ? 1.4 : 1.7
    return (
      <Icon
        className="brand-badge-pump"
        x={20 - side / 2}
        y={20 - side / 2}
        width={side}
        height={side}
        strokeWidth={(stroke * 24 * 40) / (side * badge)}
        aria-hidden
      />
    )
  }
/** The badge of every station whose banner we have no logo of: one plain pump. */
export const IconBadgePump = badgeIcon(Fuel)

/** "Y aller": the one solid icon, like the arrow of a maps app. */
export const IconGo = icon(Navigation, 16, { fill: 'currentColor' })
/** A road warning sign: the one icon with a colour of its own (DESIGN.md, Jaune panneau). */
export const IconWarning = icon(TriangleAlert, 16, { fill: 'var(--warning)', stroke: 'var(--on-warning)' })
