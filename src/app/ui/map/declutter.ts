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
const BUBBLE_HEIGHT = 48
const BUBBLE_GAP = 3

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

/**
 * The room a town bubble is sure to take before it is drawn and measured: a little less than it will. Two bubbles
 * whose sure rooms overlap can never both be shown, so the dearer one is not put on the map at all.
 */
export function sureBubbleBox(x: number, y: number, name: string): Box {
  // the styles cut a name at 104 px; a letter is about 6.4 px wide, and the price under it about 40 px
  const width = Math.min(Math.max(name.length * 6.4, 40), 104)
  const height = BUBBLE_HEIGHT - 12
  return { x: x - width / 2, y: y - height / 2, width, height }
}

/** A bubble is centred on (x, y) and as wide as its text (`ownWidth`). */
export function bubbleBox(x: number, y: number, ownWidth: number): Box {
  const width = ownWidth + 2 * BUBBLE_GAP
  return { x: x - width / 2, y: y - BUBBLE_HEIGHT / 2, width, height: BUBBLE_HEIGHT }
}
