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

/** One of the items `claimEach` gives room to, and how far it moved from its own spot to get it, in px. */
export interface Placed<T> {
  item: T
  dx: number
  dy: number
}

/**
 * Which of `items` get their room on the map, clear of what is `taken` already (signs, which nothing moves aside)
 * and of each other, with at least `apart` px between two of them; the room of those kept is added to `taken`. `items` come in their usual order, the one that
 * usually wins first. Where one would overlap some already kept, it takes their room only if it `wins` over every
 * one of them, and they step back. Otherwise it slides aside, up to `upTo` px (`asideFrom`), clear of the signs
 * and of every bubble that wins over it, all in one move from its own spot; where it lands, those in its way that
 * it wins over step back. With no such move, it steps back itself. One that stepped back gets its room again at the
 * end if what was in its way has stepped back too, or if it can slide clear of what is still there; once, it may
 * also slide aside as above, and those it wins over there step back in turn. And one that `outranks` everything
 * left in its way (a busy city, among villages) takes that room whatever happened before: nothing it outranks ever
 * hides it. `outranks` must be an order (if a outranks b and b outranks c, a outranks c),
 * and something that outranks another also `wins` over it. The same items always give the same answer, in the
 * usual order.
 */
export function claimEach<T>(
  items: T[],
  boxOf: (item: T) => Box,
  taken: Box[],
  wins: (a: T, b: T) => boolean,
  outranks: (a: T, b: T) => boolean = () => false,
  upTo = 0,
  apart = 0,
): Placed<T>[] {
  const home = new Map(items.map((item) => [item, boxOf(item)]))
  /** where each one kept sits */
  const at = new Map<T, Box>()
  let kept: T[] = []
  /** the room one kept holds against the others: its own and `apart` px of map all around it */
  const keeps = (item: T) => {
    const box = at.get(item)!
    return { x: box.x - apart, y: box.y - apart, width: box.width + 2 * apart, height: box.height + 2 * apart }
  }
  /** Where `item` can go, given what it `beats`: its own spot, or a short way from it. Null if nowhere. */
  const spotFor = (item: T, beats: (a: T, b: T) => boolean): Box | null => {
    const own = home.get(item)!
    const inTheWay = kept.filter((other) => overlap(keeps(other), own))
    if (free(taken, own) && inTheWay.every((other) => beats(item, other))) return own
    if (!upTo) return null
    const stronger = kept.filter((other) => !beats(item, other)).map(keeps)
    const aside = asideFrom([...taken, ...stronger], own, upTo)
    return aside ? { ...own, x: own.x + aside.dx, y: own.y + aside.dy } : null
  }
  const takeRoom = (item: T, room: Box) => {
    kept = kept.filter((other) => !overlap(keeps(other), room))
    kept.push(item)
    at.set(item, room)
  }
  for (const item of items) {
    const room = spotFor(item, wins)
    if (room) takeRoom(item, room)
  }
  // Then those left out, in the usual order, until nothing changes: one with room now (where it is, or a short way
  // from it) gets it again, and one that outranks all that is in its way takes that room. Each time a bubble is
  // added, and only those it outranks give way to it, so this ends. Each one also has a second chance, once: to
  // slide aside as in the first pass (a bubble that slid onto it pushed it out: it slides on in turn).
  const secondChance = new Set(items)
  for (let changed = true; changed;) {
    changed = false
    for (const item of items) {
      if (kept.includes(item)) continue
      let room = spotFor(item, outranks)
      if (!room && secondChance.delete(item)) room = spotFor(item, wins)
      if (!room) continue
      takeRoom(item, room)
      changed = true
    }
  }
  const shown = new Set(kept)
  return items
    .filter((item) => shown.has(item))
    .map((item) => {
      const room = at.get(item)!
      taken.push(room)
      const own = home.get(item)!
      return { item, dx: room.x - own.x, dy: room.y - own.y }
    })
}

/**
 * How far a bubble moves aside to be clear of the signs, in px across and down: not at all when none is in its
 * way. Otherwise it slides straight up, down, left or right, the shortest way that clears every sign, and never
 * more than `upTo` px: a bubble stays over the place it speaks for. Null when no such move clears them: the
 * bubble has no room. A sign is not moved for a bubble, and a bubble is not dropped for touching a sign's corner.
 */
export function asideFrom(signs: Box[], box: Box, upTo: number): { dx: number; dy: number } | null {
  const inTheWay = signs.filter((sign) => overlap(sign, box))
  if (!inTheWay.length) return { dx: 0, dy: 0 }
  const left = Math.min(...inTheWay.map((sign) => sign.x)) - (box.x + box.width)
  const right = Math.max(...inTheWay.map((sign) => sign.x + sign.width)) - box.x
  const up = Math.min(...inTheWay.map((sign) => sign.y)) - (box.y + box.height)
  const down = Math.max(...inTheWay.map((sign) => sign.y + sign.height)) - box.y
  // whole px, away from the sign; of two ways as short, always the same one
  const ways = [
    { dx: 0, dy: Math.ceil(down) },
    { dx: 0, dy: Math.floor(up) },
    { dx: Math.ceil(right), dy: 0 },
    { dx: Math.floor(left), dy: 0 },
  ]
  const length = ({ dx, dy }: { dx: number; dy: number }) => Math.abs(dx) + Math.abs(dy)
  return (
    ways
      .filter((way) => length(way) <= upTo)
      .sort((a, b) => length(a) - length(b))
      .find(({ dx, dy }) => free(signs, { ...box, x: box.x + dx, y: box.y + dy })) ?? null
  )
}

// How much room each thing takes on the map, in px. The sizes follow styles/map.css.
const SIGN = {
  selected: { width: 96, height: 46 },
  reference: { width: 74, height: 52 },
  plain: { width: 62, height: 34 },
}
const RING = 2
const DOT = 12 + 2 * RING
const POSITION_DOT = 18
const QUIET_TAG = { width: 56, height: 30 }
/** A quiet tag sits this far above its station, clear of the dot. */
export const QUIET_LIFT = 8
const BUBBLE_GAP = 3
/** What the styles give a town bubble: a name no wider than 88 px, 9 px beside it, and 42 px in all with a name on one line. */
const BUBBLE = { widest: 88, beside: 9, narrowest: 34, height: 42, secondLine: 13 }

/** Where a sign is, seen from its station: it stands on it, unless told otherwise. */
export type Side = 'above' | 'below' | 'right' | 'left'
/** A sign beside or under its station is this far from it: the room its pointer takes. */
const POINTER = 6

/**
 * A solid sign for the station at (x, y), on one side of it, `push` px further from it than its pointer alone
 * would put it. The selected one is wider, the reference one taller.
 */
export function signBox(
  x: number,
  y: number,
  selected: boolean,
  reference: boolean,
  side: Side = 'above',
  push = 0,
): Box {
  const { width } = selected ? SIGN.selected : reference ? SIGN.reference : SIGN.plain
  const { height } = reference ? SIGN.reference : selected ? SIGN.selected : SIGN.plain
  if (side === 'above') return { x: x - width / 2, y: y - height - push, width, height }
  if (side === 'below') return { x: x - width / 2, y: y + push, width, height }
  const beside = POINTER + push
  return { x: side === 'right' ? x + beside : x - beside - width, y: y - height / 2, width, height }
}

/**
 * The places a sign that may leave the top of its station tries, in order, until one is free: the reference's and
 * the selected one's. It must stay readable: when the place above its station is taken (the best station's sign,
 * often, from far out) it hangs under the station or sits beside it, and when those are taken too (the two
 * stations are on one spot at that zoom) it moves away a step at a time, until it clears the other sign: right
 * under it, usually.
 */
export const SIGN_PLACES: { side: Side; push: number }[] = [0, 12, 24, 36, 48].flatMap((push) =>
  (['above', 'below', 'right', 'left'] as const).map((side) => ({ side, push })),
)

/** A solid sign to place: where its station is on screen, in px, and what makes it stand out. */
export interface SignAt {
  x: number
  y: number
  best?: boolean
  selected?: boolean
  reference?: boolean
}

/** What became of a sign: how much it counts (0, the best fill-up, to 3, a plain one) and where it went. */
export interface SignPlaced {
  rank: number
  /** whole, on that side of its station; null when it is not shown whole */
  place: { side: Side; push: number } | null
  /** not on the map at this zoom at all; otherwise a sign that is not whole shrinks to a dot */
  gone: boolean
}

/**
 * How far a sign is lifted off its station, in whole px: every station keeps its small dot, `reach` px from its
 * middle to its outer edge, and the sign's pointer ends on top of it.
 */
export const liftOver = (reach: number) => Math.ceil(reach)

/**
 * Gives the solid signs their room, and says where each one went (in the order they came in, their rank order)
 * and what they took (`taken`).
 *
 * The best fill-up comes first and stands on its station: nothing ever takes its room, so it is on the map
 * wherever signs are. Then the selected one and the reference, which hang under their station or sit beside it when the place
 * above is taken (`SIGN_PLACES`). Then the others in the order they came, which only stand on their station: one
 * with no room is not whole.
 *
 * `keep` says which signs the map shows at its zoom: all of them up close, only those that stand out from
 * further out, where the person's stations are all on one spot, and none over the whole province: there the map
 * is about regions, and one station's price says nothing of them.
 * `lift` is how far every sign is from its station, clear of the station's dot (`liftOver`).
 * `covers` are what lies over the map (the controls, the cards) and past its edges: the selected sign and the
 * reference's take a place clear of them when there is one, so that one whose place above is taken goes beside its
 * station rather than under the cards. With none clear, they go where they would without them.
 */
export function placeSigns(
  signs: SignAt[],
  lift = 0,
  keep: 'all' | 'standouts' | 'none' = 'all',
  covers: Box[] = [],
): { placed: SignPlaced[]; taken: Box[] } {
  const rankOf = (sign: SignAt) => (sign.best ? 0 : sign.selected ? 1 : sign.reference ? 2 : 3)
  const kept = keep === 'all' ? 3 : keep === 'standouts' ? 2 : -1
  const taken: Box[] = []
  const placed: SignPlaced[] = signs.map((sign) => ({ rank: rankOf(sign), place: null, gone: false }))
  const mostImportantFirst = signs.map((_sign, i) => i).sort((a, b) => placed[a].rank - placed[b].rank || a - b)
  for (const i of mostImportantFirst) {
    const sign = signs[i]
    const { rank } = placed[i]
    if (rank > kept) {
      placed[i].gone = true
      continue
    }
    const movable = rank === 1 || rank === 2
    const places = movable ? SIGN_PLACES : SIGN_PLACES.slice(0, 1)
    const roomAt = ({ side, push }: { side: Side; push: number }) =>
      signBox(sign.x, sign.y, !!sign.selected, !!sign.reference, side, push + lift)
    const place =
      (movable ? places.find((at) => free(taken, roomAt(at)) && free(covers, roomAt(at))) : undefined) ??
      places.find((at) => free(taken, roomAt(at))) ??
      null
    if (place) taken.push(roomAt(place))
    placed[i].place = place
  }
  return { placed, taken }
}

/** A sign with no room shrinks to a dot that stands on its station at (x, y): 12 px, and the 2 px ring around it. */
export function dotBox(x: number, y: number): Box {
  return { x: x - DOT / 2, y: y - DOT + RING, width: DOT, height: DOT }
}

/** That dot without its ring: drawn whole or not at all, so none of this may be under a sign or a bubble. */
export function dotBody(x: number, y: number): Box {
  return { x: x - DOT / 2 + RING, y: y - DOT + 2 * RING, width: DOT - 2 * RING, height: DOT - 2 * RING }
}

/** The person's own dot is centred on (x, y): 18 px. No other dot touches it. */
export function positionBox(x: number, y: number): Box {
  return { x: x - POSITION_DOT / 2, y: y - POSITION_DOT / 2, width: POSITION_DOT, height: POSITION_DOT }
}

/** A round dot centred on (x, y). */
export interface Dot {
  x: number
  y: number
}

/**
 * The order the small dots are sorted out in (`clearDots`): the stations with a card first, as they are ranked,
 * then the others, the cheapest first and always in the same order. Of two dots that would touch, a station
 * with a card keeps its own.
 */
export function dotOrder<T extends { id: string }>(stations: T[], ranked: string[], priceOf: (station: T) => number) {
  const rank = new Map(ranked.map((id, i) => [id, i]))
  const rankOf = (station: T) => rank.get(station.id) ?? ranked.length
  return [...stations].sort(
    (a, b) => rankOf(a) - rankOf(b) || priceOf(a) - priceOf(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

/**
 * Which of the small round dots of the stations are drawn: `dots` are all `radius` px wide and come the most
 * important first. One that would touch a dot already kept, or reach under anything in `covers` (a sign, a
 * bubble, a bigger dot), is left out: a dot is drawn whole and alone, or not at all.
 */
export function clearDots(dots: Dot[], radius: number, covers: Box[]): boolean[] {
  // kept dots are found by the square they are in: one dot can only touch those of the squares around its own
  const side = 2 * radius
  const squares = new Map<string, Dot[]>()
  return dots.map((dot) => {
    const box = { x: dot.x - radius, y: dot.y - radius, width: side, height: side }
    if (!free(covers, box)) return false
    const column = Math.floor(dot.x / side)
    const row = Math.floor(dot.y / side)
    for (let c = column - 1; c <= column + 1; c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        for (const other of squares.get(`${c}:${r}`) ?? []) {
          if ((other.x - dot.x) ** 2 + (other.y - dot.y) ** 2 < side ** 2) return false
        }
      }
    }
    const square = squares.get(`${column}:${row}`)
    if (square) square.push(dot)
    else squares.set(`${column}:${row}`, [dot])
    return true
  })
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
 * The name a region bubble writes: the whole name, on two lines when it needs them ("Saguenay–Lac-" over
 * "Saint-Jean"); only when even two lines cannot hold it, what comes before its first hyphen ("Gaspésie" for
 * "Gaspésie–Îles-de-la-Madeleine"). `widthOf` measures a piece of text, in px.
 */
export function regionLabel(name: string, widthOf: (text: string) => number = aboutAsWide) {
  if (widthOf(name) <= BUBBLE.widest) return name
  const onTwoLines = [...name.matchAll(/[-–\s]/g)].some(({ index }) => {
    const cut = index + 1
    return Math.max(widthOf(name.slice(0, cut).trimEnd()), widthOf(name.slice(cut))) <= BUBBLE.widest
  })
  return onTwoLines ? name : name.split(/[-–]/)[0]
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
