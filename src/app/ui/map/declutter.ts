// Keeping the map readable: two things never sit on top of each other, and the more important one keeps the space.
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

/** Is the space for `box` still free? */
export const free = (taken: Box[], box: Box) => !taken.some((other) => overlap(other, box))

/** Takes the space for `box` and says so, unless something already has it. Call it for the most important things first. */
export function claim(taken: Box[], box: Box): boolean {
  if (!free(taken, box)) return false
  taken.push(box)
  return true
}

// How much room each thing takes on the map, in px. The sizes follow styles/map.css.
const SIGN = {
  selected: { width: 96, height: 46 },
  reference: { width: 74, height: 52 },
  plain: { width: 62, height: 34 },
}
const RING = 2
const DOT = 12 + 2 * RING
const QUIET_TAG = { width: 56, height: 30 }
/** A quiet tag sits this far above its station, clear of the dot. */
export const QUIET_LIFT = 8
const BUBBLE_GAP = 3
/** What the styles give a town bubble: a name no wider than 88 px, 9 px beside it, and 42 px in all with a name on one line. */
const BUBBLE = { widest: 88, beside: 9, narrowest: 34, height: 42, secondLine: 13 }

/** A solid sign stands on its station at (x, y). The selected one is wider, the reference one taller. */
export function signBox(x: number, y: number, selected: boolean, reference: boolean): Box {
  const { width } = selected ? SIGN.selected : reference ? SIGN.reference : SIGN.plain
  const { height } = reference ? SIGN.reference : selected ? SIGN.selected : SIGN.plain
  return { x: x - width / 2, y: y - height, width, height }
}

/** A sign with no room shrinks to a dot that stands on its station at (x, y): 12 px, and the 2 px ring around it. */
export function dotBox(x: number, y: number): Box {
  return { x: x - DOT / 2, y: y - DOT + RING, width: DOT, height: DOT }
}

/** The middle of that dot: once this much of it is under something, the dot no longer says anything. */
export function dotCore(x: number, y: number): Box {
  return { x: x - DOT / 4, y: y - DOT + RING + DOT / 4, width: DOT / 2, height: DOT / 2 }
}

export function quietBox(x: number, y: number): Box {
  return { x: x - QUIET_TAG.width / 2, y: y - QUIET_TAG.height - QUIET_LIFT / 2, ...QUIET_TAG }
}

/** A letter of a bubble's name is about this wide, in px, when the text cannot be measured. */
const aboutAsWide = (text: string) => text.length * 6.4

/**
 * How a bubble's name is laid out: on one line when it fits, otherwise on two of about the same length, cut after
 * a hyphen, a dash or a space ("Saint-Jean-" over "sur-Richelieu"). `widthOf` measures a piece of text, in px.
 */
export function nameLines(name: string, widthOf: (text: string) => number = aboutAsWide) {
  const whole = widthOf(name)
  if (whole <= BUBBLE.widest) return { lines: 1, width: whole }
  let width = BUBBLE.widest
  for (const { index } of name.matchAll(/[-–\s]/g)) {
    const cut = index + 1
    width = Math.min(width, Math.max(widthOf(name.slice(0, cut).trimEnd()), widthOf(name.slice(cut))))
  }
  return { lines: 2, width }
}

/**
 * The room a town bubble will take, worked out before it is drawn: its text and the air kept around it. Two
 * bubbles whose rooms overlap could not both be shown, so the less important one is not put on the map at all.
 */
export function sureBubbleBox(x: number, y: number, name: string, widthOf?: (text: string) => number): Box {
  const text = nameLines(name, widthOf)
  const width = Math.max(text.width, BUBBLE.narrowest) + 2 * BUBBLE.beside
  const height = BUBBLE.height + (text.lines - 1) * BUBBLE.secondLine
  return bubbleBox(x, y, { width, height })
}

/** A bubble is centred on (x, y), as wide and as tall as its text (`own`), with a little air around it. */
export function bubbleBox(x: number, y: number, own: { width: number; height: number }): Box {
  const width = own.width + 2 * BUBBLE_GAP
  const height = own.height + 2 * BUBBLE_GAP
  return { x: x - width / 2, y: y - height / 2, width, height }
}
