import { describe, expect, it } from 'vitest'
import type { Box } from './declutter'
import {
  SIGN_PLACES,
  asideFrom,
  claim,
  claimEach,
  clearDots,
  dotBody,
  dotBox,
  dotOrder,
  free,
  liftOver,
  nameLines,
  placeSigns,
  positionBox,
  regionLabel,
  signBox,
  sureBubbleBox,
} from './declutter'

const box = (x: number, y: number): Box => ({ x, y, width: 10, height: 10 })

describe('bubbles that would overlap', () => {
  interface Item {
    name: string
    x: number
    /** a smaller number goes first in the usual order */
    order: number
    /** what it wins over, whatever the order */
    beats?: string[]
    y?: number
  }
  const item = (name: string, x: number, order: number, beats: string[] = [], y = 0): Item => ({
    name,
    x,
    order,
    beats,
    y,
  })
  const wide = (it: Item): Box => ({ x: it.x, y: it.y ?? 0, width: 30, height: 20 })
  const wins = (a: Item, b: Item) => a.beats!.includes(b.name) || (!b.beats!.includes(a.name) && a.order < b.order)
  const shown = (items: Item[], taken: Box[] = []) =>
    claimEach(
      [...items].sort((a, b) => a.order - b.order),
      wide,
      taken,
      wins,
    ).map(({ item }) => item.name)

  it('keep the usual order when nothing wins against it', () => {
    expect(shown([item('town', 0, 1), item('village', 10, 2), item('far', 100, 3)])).toEqual(['town', 'far'])
  })
  it('give the space to one that wins over the one in its way, which steps back', () => {
    expect(shown([item('town', 0, 1), item('cheap village', 10, 2, ['town'])])).toEqual(['cheap village'])
  })
  it('keep `apart` px of map between two of them, but not between one and a sign', () => {
    // 10 px apart
    const pair = [item('a', 0, 1), item('b', 40, 2)]
    const spaced = (items: Item[], taken: Box[] = []) =>
      claimEach(items, wide, taken, wins, () => false, 0, 24).map(({ item }) => item.name)
    expect(shown(pair)).toEqual(['a', 'b'])
    expect(spaced(pair)).toEqual(['a'])
    expect(spaced([item('a', 0, 1)], [{ x: 40, y: 0, width: 30, height: 20 }])).toEqual(['a'])
  })
  it('give it only when it wins over every one in its way', () => {
    const items = [item('a', 0, 1), item('b', 40, 2), item('c', 25, 3, ['a'])]
    expect(shown(items)).toEqual(['a', 'b'])
  })
  it('give the space back to one that only lost to a bubble that stepped back', () => {
    // b loses to a; a steps back for c, which is clear of b: b comes back
    const items = [item('a', 20, 1), item('b', 0, 2), item('c', 40, 3, ['a'])]
    expect(shown(items)).toEqual(['b', 'c'])
  })
  it('never take the space of a sign', () => {
    const taken = [{ x: 0, y: 0, width: 10, height: 10 }]
    expect(shown([item('town', 0, 1), item('cheap village', 5, 2, ['town'])], taken)).toEqual([])
    expect(taken).toHaveLength(1)
  })
  it('take the room of those shown, for what comes after', () => {
    const taken: Box[] = []
    shown([item('town', 0, 1), item('far', 100, 2)], taken)
    expect(taken).toHaveLength(2)
  })
  it('give the same answer whatever order they arrive in, even when each wins over the next in a circle', () => {
    // a beats b, b beats c, c beats a: all three on one spot
    const circle = [item('a', 0, 1), item('b', 5, 2), item('c', 10, 3, ['a'])]
    const once = shown(circle)
    expect(once).toHaveLength(1)
    expect(shown([...circle].reverse())).toEqual(once)
    expect(shown([circle[1], circle[2], circle[0]])).toEqual(once)
  })
  it('keep what they show when a bubble far away comes or goes, as the map moves', () => {
    const here = [item('town', 0, 2), item('cheap village', 10, 3, ['town']), item('city', 60, 1)]
    const before = shown(here)
    expect(shown([...here, item('edge', 300, 0)])).toEqual(['edge', ...before])
  })

  describe('that may slide aside', () => {
    /** As `shown`, where a bubble may slide `upTo` px: each one shown, with how far it moved. */
    const slid = (items: Item[], taken: Box[] = [], upTo = 48) =>
      claimEach(
        [...items].sort((a, b) => a.order - b.order),
        wide,
        taken,
        wins,
        () => false,
        upTo,
      ).map(({ item, dx, dy }) => `${item.name} ${dx},${dy}`)

    it('a bubble that loses slides out of the way, the shortest way, instead of going', () => {
      expect(slid([item('town', 0, 1), item('village', 10, 2)])).toEqual(['town 0,0', 'village 0,20'])
      // with no room to slide, it goes as before
      expect(shown([item('town', 0, 1), item('village', 10, 2)])).toEqual(['town'])
    })

    it('never slides into one that beats it: it takes another way out', () => {
      // below the town is a city that also beats the village: the village goes up
      const items = [item('town', 0, 1), item('city', 10, 0, [], 20), item('village', 10, 2)]
      expect(slid(items)).toEqual(['city 0,0', 'town 0,0', 'village 0,-20'])
    })

    it('slides off a sign and a bubble in one move, never further than it may', () => {
      // a sign over its left half and the town over its right: the way out is up or down, 20 px
      const sign: Box = { x: 0, y: 0, width: 20, height: 20 }
      const items = [item('town', 30, 1), item('village', 10, 2)]
      expect(slid(items, [sign])).toEqual(['town 0,0', 'village 0,20'])
      expect(slid(items, [sign], 19)).toEqual(['town 0,0'])
    })

    it('takes the room of a bubble it beats where it slides to: that one slides in turn, if it can', () => {
      // the village loses to the town, beats the hamlet above it; a sign is in the way below
      const sign: Box = { x: 10, y: 20, width: 30, height: 20 }
      const items = [item('town', 0, 1), item('hamlet', 10, 2, [], -25), item('village', 10, 3, ['hamlet'])]
      expect(slid(items, [sign])).toEqual(['town 0,0', 'hamlet 0,-15', 'village 0,-20'])
      // with a bubble above it that beats it too, the hamlet slides the next shortest way, and with no room
      // for that either, it is left out
      const above = item('peak', 10, 0, [], -45)
      expect(slid([...items, above], [sign])).toEqual(['peak 0,0', 'town 0,0', 'hamlet 30,0', 'village 0,-20'])
      expect(slid([...items, above], [sign], 29)).toEqual(['peak 0,0', 'town 0,0', 'village 0,-20'])
    })

    it('a bubble pushed out by one that slid onto it slides on in turn, pushing out one it wins over', () => {
      // signs above, below and right: every bubble here can only slide sideways
      const signs: Box[] = [
        { x: 50, y: 20, width: 100, height: 20 },
        { x: 50, y: -20, width: 100, height: 20 },
        { x: 140, y: 0, width: 20, height: 20 },
      ]
      // the cheap one loses to the town where it is, slides left onto the middle one, which it wins over; that one
      // slides left in turn onto the last one, which slides on into the free space
      const items = [
        item('town', 100, 1),
        item('middle', 60, 2),
        item('last', 30, 3),
        item('cheap', 110, 4, ['middle']),
      ]
      expect(slid(items, signs)).toEqual(['town 0,0', 'middle -20,0', 'last -20,0', 'cheap -40,0'])
    })

    it('never leaves two bubbles on top of each other or on a sign, and gives the same answer every time', () => {
      let seed = 11
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let round = 0; round < 40; round++) {
        const items = Array.from({ length: 25 }, (_, i) =>
          item(`b${i}`, Math.floor(random() * 300), i, [], Math.floor(random() * 300)),
        )
        // a few win out of order, as a clearly cheaper bubble does
        for (const it of items) if (random() < 0.3) it.beats = [`b${Math.floor(random() * 25)}`]
        const signs = Array.from({ length: 4 }, () => ({
          x: random() * 300,
          y: random() * 300,
          width: 62,
          height: 34,
        }))
        const taken = [...signs]
        const result = claimEach(items, wide, taken, wins, () => false, 48)
        const rooms = taken.slice(signs.length)
        expect(rooms).toHaveLength(result.length)
        rooms.forEach((room, i) => {
          expect(free(signs, room)).toBe(true)
          expect(free([...rooms.slice(0, i), ...rooms.slice(i + 1)], room)).toBe(true)
          expect(Math.abs(result[i].dx) + Math.abs(result[i].dy)).toBeLessThanOrEqual(48)
        })
        const again = claimEach([...items], wide, [...signs], wins, () => false, 48)
        expect(again).toEqual(result)
      }
    })
  })

  describe('with a much bigger place among them', () => {
    /** As `shown`, where `known` (the much bigger places) outrank everything else, and so win over it. */
    const shownWith = (known: string[], items: Item[], taken: Box[] = []) => {
      const outranks = (a: Item, b: Item) => known.includes(a.name) && !known.includes(b.name)
      return claimEach(
        [...items].sort((a, b) => a.order - b.order),
        wide,
        taken,
        (a, b) => outranks(a, b) || (!outranks(b, a) && wins(a, b)),
        outranks,
      ).map(({ item }) => item.name)
    }

    it('the city keeps the space, whatever the village wins over otherwise', () => {
      const items = [item('city', 0, 1), item('cheap village', 10, 2, ['city'])]
      expect(shownWith(['city'], items)).toEqual(['city'])
      expect(shownWith([], items)).toEqual(['cheap village'])
    })

    it('is never left hidden by a village: it takes the room back from one that came after it stepped back', () => {
      // the city loses to the cheap city beside it, which then steps back for a cheaper one further on; a village
      // took the room in between: without the last word, the city would stay hidden behind the village
      const items = [
        item('cheap city', 20, 1),
        item('city', 0, 2),
        item('cheaper city', 45, 3, ['cheap city']),
        item('village', -25, 4),
      ]
      const cities = ['city', 'cheap city', 'cheaper city']
      expect(shownWith(cities, items)).toEqual(['city', 'cheaper city'])
      // the same four as plain places: the first to be clear keeps the room
      expect(shownWith([], [...items.slice(0, 3), item('village', -25, 0)])).toEqual(['village', 'cheaper city'])
      // and what that village was hiding, clear of the city, gets the room it left
      expect(shownWith(cities, [...items, item('hamlet', -50, 5)])).toEqual(['city', 'cheaper city', 'hamlet'])
    })

    it('still gives way to a sign', () => {
      const taken = [{ x: 0, y: 0, width: 10, height: 10 }]
      expect(shownWith(['city'], [item('city', 0, 1), item('village', 40, 2)], taken)).toEqual(['village'])
    })

    it('leaves the others as they were when it is clear of them', () => {
      const here = [item('town', 0, 2), item('cheap village', 10, 3, ['town'])]
      expect(shownWith(['city'], [...here, item('city', 100, 1)])).toEqual(['city', ...shown(here)])
    })
  })
})

describe('a bubble that a sign would cover', () => {
  const sign: Box = { x: 100, y: 100, width: 62, height: 34 }
  const bubble = (x: number, y: number): Box => ({ x, y, width: 80, height: 48 })
  const moved = (b: Box, by: { dx: number; dy: number }): Box => ({ ...b, x: b.x + by.dx, y: b.y + by.dy })

  it('stays where it is when no sign is in its way', () => {
    expect(asideFrom([sign], bubble(300, 100), 48)).toEqual({ dx: 0, dy: 0 })
    expect(asideFrom([], bubble(100, 100), 48)).toEqual({ dx: 0, dy: 0 })
    // touching is not overlapping
    expect(asideFrom([sign], bubble(162, 100), 48)).toEqual({ dx: 0, dy: 0 })
  })

  it("slides the shortest way out when only the sign's corner is in it", () => {
    // 12 px of the sign are over its left edge, 21 px over its top: it goes right
    const corner = bubble(150, 113)
    expect(asideFrom([sign], corner, 48)).toEqual({ dx: 12, dy: 0 })
    expect(free([sign], moved(corner, asideFrom([sign], corner, 48)!))).toBe(true)
    // and the other way round: it goes down
    expect(asideFrom([sign], bubble(120, 125), 48)).toEqual({ dx: 0, dy: 9 })
    expect(asideFrom([sign], bubble(30, 80), 48)).toEqual({ dx: -10, dy: 0 })
    expect(asideFrom([sign], bubble(90, 60), 48)).toEqual({ dx: 0, dy: -8 })
  })

  it('always clears a sign standing right in its middle, straight up or down', () => {
    for (let y = 60; y <= 130; y += 5) {
      const under = bubble(91, y)
      const aside = asideFrom([sign], under, 48)
      expect(aside, `bubble at ${y}`).not.toBeNull()
      expect(aside!.dx).toBe(0)
      expect(free([sign], moved(under, aside!))).toBe(true)
    }
  })

  it('never goes farther than it may: with no short way out, it has no room', () => {
    const big: Box = { x: 0, y: 0, width: 400, height: 400 }
    expect(asideFrom([big], bubble(160, 176), 48)).toBeNull()
    expect(asideFrom([sign], bubble(120, 125), 8)).toBeNull()
  })

  it('does not slide out of one sign into another', () => {
    // the short way out of the first sign is to the right, where a second one stands: it goes down, the next shortest
    const second: Box = { x: 170, y: 100, width: 62, height: 34 }
    const corner = bubble(150, 113)
    const aside = asideFrom([sign, second], corner, 48)!
    expect(aside).toEqual({ dx: 0, dy: 21 })
    expect(free([sign, second], moved(corner, aside))).toBe(true)
  })

  it('moves by whole px, the same way each time', () => {
    const aside = asideFrom([sign], bubble(150.4, 113.2), 48)!
    expect(Number.isInteger(aside.dx) && Number.isInteger(aside.dy)).toBe(true)
    expect(free([sign], moved(bubble(150.4, 113.2), aside))).toBe(true)
    expect(asideFrom([sign], bubble(150.4, 113.2), 48)).toEqual(aside)
  })

  it("Montréal chosen as the place, from far out: the best price's sign stands in Montréal's bubble, which slides clear and shows", () => {
    // as reported at zoom 8.5 on a phone: the sign of the cheapest station of the place at (131, 458), Montréal's
    // bubble around (190, 421)
    const best = signBox(131, 458, false, false)
    const montreal = sureBubbleBox(190, 421, 'Montréal')
    expect(free([best], montreal)).toBe(false)
    const aside = asideFrom([best], montreal, 48)!
    const room = moved(montreal, aside)
    expect(Math.abs(aside.dx) + Math.abs(aside.dy)).toBeLessThanOrEqual(24)
    const taken = [best]
    expect(
      claimEach(
        ['Montréal'],
        () => room,
        taken,
        () => true,
      ),
    ).toEqual([{ item: 'Montréal', dx: 0, dy: 0 }])
    // given its own spot, it makes the same move itself
    expect(
      claimEach(
        ['Montréal'],
        () => montreal,
        [best],
        () => true,
        () => false,
        48,
      ),
    ).toEqual([{ item: 'Montréal', ...aside }])
  })
})

describe('claiming space on the map', () => {
  it('goes to whoever asks first', () => {
    const taken: Box[] = []
    expect(claim(taken, box(0, 0))).toBe(true)
    expect(claim(taken, box(5, 5))).toBe(false) // overlaps the first
    expect(claim(taken, box(20, 0))).toBe(true)
    expect(taken).toHaveLength(2)
  })
  it('lets two things touch without overlapping', () => {
    const taken: Box[] = []
    claim(taken, box(0, 0))
    expect(claim(taken, box(10, 0))).toBe(true)
  })
})

describe("a bubble's name", () => {
  // every letter 6 px wide
  const widthOf = (text: string) => text.length * 6

  it('is on one line when it fits', () => {
    expect(nameLines('Montréal', widthOf)).toEqual({ lines: 1, width: 48 })
  })
  it('takes two lines of about the same length when it does not, cut after a hyphen or a space', () => {
    // "Saint-Jean-" over "sur-Richelieu"
    expect(nameLines('Saint-Jean-sur-Richelieu', widthOf)).toEqual({ lines: 2, width: 13 * 6 })
    // "Le Plateau-" over "Mont-Royal"
    expect(nameLines('Le Plateau-Mont-Royal', widthOf)).toEqual({ lines: 2, width: 11 * 6 })
  })
  it('is never wider than the styles let it be, however long', () => {
    expect(nameLines('Sainte-Catherine-de-la-Jacques-Cartier', widthOf)).toEqual({ lines: 2, width: 88 })
  })
  it('makes the bubble wider or taller, around the same spot', () => {
    const short = sureBubbleBox(100, 100, 'Laval', widthOf)
    const long = sureBubbleBox(100, 100, 'Saint-Jean-sur-Richelieu', widthOf)
    expect(long.width).toBeGreaterThan(short.width)
    expect(long.height).toBeGreaterThan(short.height)
    for (const box of [short, long]) {
      expect(box.x + box.width / 2).toBe(100)
      expect(box.y + box.height / 2).toBe(100)
    }
  })
})

describe('the small dots of the stations', () => {
  it('are drawn when they are clear of each other', () => {
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 0, y: 10 },
        ],
        5,
        [],
      ),
    ).toEqual([true, true, true])
  })
  it('never overlap: of two that would touch, the first (the more important) is the one drawn', () => {
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 9, y: 0 },
          { x: 20, y: 0 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false, true])
    // across the corner of a square too
    expect(
      clearDots(
        [
          { x: 9.9, y: 9.9 },
          { x: 10.1, y: 10.1 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false])
  })
  it('a dot left out does not push away the next one', () => {
    // the second touches the first and is left out; the third only touched the second
    expect(
      clearDots(
        [
          { x: 0, y: 0 },
          { x: 8, y: 0 },
          { x: 16, y: 0 },
        ],
        5,
        [],
      ),
    ).toEqual([true, false, true])
  })
  it('are left out as soon as any part of them is under a sign or a bubble: no sliver peeks out', () => {
    const sign: Box = { x: 0, y: 0, width: 60, height: 30 }
    const dots = [
      { x: 30, y: 15 }, // under it
      { x: 62, y: 15 }, // half under its edge
      { x: 64.9, y: 15 }, // a sliver under its edge
      { x: 65, y: 15 }, // touching it
      { x: 80, y: 15 }, // clear
    ]
    expect(clearDots(dots, 5, [sign])).toEqual([false, false, false, true, true])
  })
})

describe('the dot a sign shrinks to', () => {
  const sign = signBox(100, 100, false, false)

  it('is drawn whole or not at all: under the edge of a sign, it is not', () => {
    // a station right beside the first one: its dot would be half under the sign
    expect(free([sign], dotBody(128, 100))).toBe(false)
    // far enough beside it, the dot is whole
    expect(free([sign], dotBody(138, 100))).toBe(true)
    // and so is one under the foot of the sign
    expect(free([sign], dotBody(100, 114))).toBe(true)
  })
  it("never touches another dot, the person's own included", () => {
    const dots: Box[] = [positionBox(100, 100)]
    expect(claim(dots, dotBox(104, 110))).toBe(false)
    expect(claim(dots, dotBox(130, 110))).toBe(true)
    expect(claim(dots, dotBox(140, 112))).toBe(false)
  })
})

describe('the reference sign', () => {
  const taken = (boxes: Box[]) => [...boxes]
  const placeFor = (x: number, y: number, others: Box[]) =>
    SIGN_PLACES.find(({ side, push }) => free(taken(others), signBox(x, y, false, true, side, push)))

  it('stands on its station when nothing is in the way', () => {
    expect(placeFor(100, 100, [])).toEqual({ side: 'above', push: 0 })
  })
  it("hangs under its station when the best station's sign has the place above", () => {
    // the best station is 40 px to the north-east: its sign is where the reference's would stand
    const best = signBox(130, 70, false, false)
    expect(placeFor(100, 100, [best])).toEqual({ side: 'below', push: 0 })
  })
  it('sits beside its station when the places above and below are taken', () => {
    const [above, below] = [signBox(100, 95, false, false), signBox(100, 150, false, false)]
    expect(placeFor(100, 100, [above, below])?.side).toBe('right')
  })
  it('moves away a step at a time when the two stations are on one spot, until it is clear of the other sign', () => {
    // the best station is 17 px east and 18 px south, and selected: its sign covers the reference station itself
    const best = signBox(117, 118, true, false)
    const place = placeFor(100, 100, [best])!
    expect(place.push).toBeGreaterThan(0)
    const box = signBox(100, 100, false, true, place.side, place.push)
    expect(free([best], box)).toBe(true)
    // it stays close: no further than a sign's height from where it would have been
    expect(place.push).toBeLessThanOrEqual(48)
  })
  it('keeps the same size wherever it goes', () => {
    for (const { side, push } of SIGN_PLACES) {
      expect(signBox(0, 0, false, true, side, push)).toMatchObject({ width: 74, height: 52 })
    }
  })
})

describe("the best fill-up's sign", () => {
  const overlap = (a: Box, b: Box) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
  /** the room of a sign that was placed whole */
  const roomOf = (
    sign: Parameters<typeof placeSigns>[0][number],
    place: { side: 'above' | 'below' | 'right' | 'left'; push: number },
    lift = 0,
  ) => signBox(sign.x, sign.y, !!sign.selected, !!sign.reference, place.side, place.push + lift)

  it('stands on its station whatever is selected right beside it: the selected sign makes way', () => {
    // the selected station is 8 px from the best one (two stations at one crossing): its wide sign would cover it
    const best = { x: 200, y: 200, best: true }
    const selected = { x: 208, y: 202, selected: true }
    const { placed } = placeSigns([best, selected])
    expect(placed[0].place).toEqual({ side: 'above', push: 0 })
    // the selected one is still whole, on another side of its station, clear of the best sign
    const aside = placed[1].place!
    expect(aside).not.toBeNull()
    expect(aside.side).not.toBe('above')
    expect(overlap(roomOf(best, placed[0].place!), roomOf(selected, aside))).toBe(false)
  })
  it('keeps its place wherever the selected station is around it, and the selected sign stays whole', () => {
    const best = { x: 200, y: 200, best: true }
    for (let dx = -120; dx <= 120; dx += 8) {
      for (let dy = -120; dy <= 120; dy += 8) {
        const selected = { x: 200 + dx, y: 200 + dy, selected: true }
        // whatever the order they come in
        for (const signs of [
          [best, selected],
          [selected, best],
        ]) {
          const { placed } = placeSigns(signs, 6)
          const [bestPlace, selectedPlace] = signs[0] === best ? placed : [placed[1], placed[0]]
          expect(bestPlace.place).toEqual({ side: 'above', push: 0 })
          expect(selectedPlace.place).not.toBeNull()
          expect(overlap(roomOf(best, bestPlace.place!, 6), roomOf(selected, selectedPlace.place!, 6))).toBe(false)
        }
      }
    }
  })
  it('keeps its place when the reference is selected right beside it', () => {
    const best = { x: 200, y: 200, best: true }
    const reference = { x: 196, y: 204, selected: true, reference: true }
    const { placed } = placeSigns([best, reference])
    expect(placed[0].place).toEqual({ side: 'above', push: 0 })
    expect(overlap(roomOf(best, placed[0].place!), roomOf(reference, placed[1].place!))).toBe(false)
  })
  it('comes before every other sign: a plain one in its way shrinks to a dot, even one ranked before it', () => {
    // in a place nothing is ranked yet and the lowest price is orange: it may not be the first of the signs
    const { placed } = placeSigns([
      { x: 210, y: 200 },
      { x: 200, y: 200, best: true },
      { x: 400, y: 200 },
    ])
    expect(placed.map(({ place }) => place != null)).toEqual([false, true, true])
    expect(placed[0].gone).toBe(false)
    expect(placed.map(({ rank }) => rank)).toEqual([3, 0, 3])
  })
  it('is off the map with the others over the whole province; from further out than a town, those that stand out stay', () => {
    const signs = [
      { x: 200, y: 200, best: true },
      { x: 204, y: 200, selected: true },
      { x: 196, y: 200, reference: true },
      { x: 600, y: 200 },
    ]
    const whole = (keep: 'all' | 'standouts' | 'none') => placeSigns(signs, 3, keep).placed.map((s) => s.place != null)
    expect(whole('all')).toEqual([true, true, true, true])
    expect(whole('standouts')).toEqual([true, true, true, false])
    expect(whole('none')).toEqual([false, false, false, false])
    // those the map does not show at that zoom are off it, not shrunk to a dot, and take no room
    expect(placeSigns(signs, 3, 'standouts').placed.map((s) => s.gone)).toEqual([false, false, false, true])
    const province = placeSigns(signs, 3, 'none')
    expect(province.placed.map((s) => s.gone)).toEqual([true, true, true, true])
    expect(province.taken).toHaveLength(0)
  })
  it('wears the look of the reference when it is the reference too, and still does not move', () => {
    const both = { x: 200, y: 200, best: true, reference: true }
    const { placed } = placeSigns([{ x: 204, y: 198, selected: true }, both])
    expect(placed[1]).toMatchObject({ rank: 0, place: { side: 'above', push: 0 } })
  })
})

describe('the selected sign near what covers the map', () => {
  const overlap = (a: Box, b: Box) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
  // a phone 390 px wide: the cards over the bottom of the map from y = 520, the top controls down to y = 96
  const covers: Box[] = [
    { x: 0, y: 520, width: 390, height: 324 },
    { x: 0, y: 0, width: 390, height: 96 },
  ]

  it('does not hang under its station into the cards when the place above it is taken: it goes beside it', () => {
    // the best station's sign takes the place above the selected one, which is just above the cards
    const best = { x: 200, y: 450, best: true }
    const selected = { x: 200, y: 480, selected: true }
    const { placed } = placeSigns([best, selected], 6, 'all', covers)
    const place = placed[1].place!
    expect(place.side === 'right' || place.side === 'left').toBe(true)
    const room = signBox(selected.x, selected.y, true, false, place.side, place.push + 6)
    expect(covers.some((cover) => overlap(cover, room))).toBe(false)
  })
  it('keeps its usual place when it is clear of them', () => {
    const { placed } = placeSigns(
      [
        { x: 200, y: 300, best: true },
        { x: 200, y: 340, selected: true },
      ],
      6,
      'all',
      covers,
    )
    expect(placed[1].place).toEqual({ side: 'below', push: 0 })
  })
  it('still finds a place, as before, when every place near it is covered', () => {
    // its station is under the cards itself: the person moved the map there
    const { placed } = placeSigns([{ x: 200, y: 700, selected: true }], 6, 'all', covers)
    expect(placed[0].place).toEqual({ side: 'above', push: 0 })
  })
})

describe('the small dot of a station with a card', () => {
  /** a small dot 5 px from its middle to its outer edge, and the room it needs to be drawn whole */
  const REACH = 5
  const dotAt = (x: number, y: number) => ({ x, y })

  it('is clear of its own sign, on whichever side the sign went: the sign is lifted off it', () => {
    const lift = liftOver(REACH)
    for (const { side, push } of SIGN_PLACES) {
      for (const [selected, reference] of [
        [false, false],
        [true, false],
        [false, true],
        [true, true],
      ]) {
        const sign = signBox(100, 100, selected, reference, side, push + lift)
        expect(clearDots([dotAt(100, 100)], REACH, [sign])).toEqual([true])
      }
    }
    // without the lift, the sign stands on the dot and the dot is left out
    expect(clearDots([dotAt(100, 100)], REACH, [signBox(100, 100, false, false)])).toEqual([false])
  })
  it('is lifted by whole pixels, never less than the dot reaches', () => {
    expect(liftOver(6.9)).toBe(7)
    expect(liftOver(7)).toBe(7)
    expect(liftOver(4.2)).toBe(5)
  })
  it('is kept when the dot of a cheaper station without a card would touch it', () => {
    const stations = [
      { id: 'cheap', price: 130, x: 104, y: 100 },
      { id: 'ranked', price: 140, x: 100, y: 100 },
      { id: 'best', price: 135, x: 300, y: 100 },
      { id: 'dear', price: 150, x: 304, y: 100 },
    ]
    const order = dotOrder(stations, ['best', 'ranked'], (s) => s.price)
    expect(order.map((s) => s.id)).toEqual(['best', 'ranked', 'cheap', 'dear'])
    const drawn = clearDots(order, REACH, [])
    expect(Object.fromEntries(order.map((s, i) => [s.id, drawn[i]]))).toEqual({
      best: true,
      ranked: true,
      cheap: false,
      dear: false,
    })
  })
  it('comes in the same order every time: the cheapest first among the others, then by name', () => {
    const stations = [
      { id: 'b', price: 140 },
      { id: 'c', price: 139 },
      { id: 'a', price: 140 },
    ]
    expect(dotOrder(stations, [], (s) => s.price).map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(dotOrder(stations.toReversed(), [], (s) => s.price).map((s) => s.id)).toEqual(['c', 'a', 'b'])
  })
  it('is still left out under the sign of another station: no dot peeks out from under a sign', () => {
    const lift = liftOver(REACH)
    const { taken } = placeSigns(
      [
        { x: 100, y: 100, best: true },
        { x: 110, y: 80 },
      ],
      lift,
    )
    // the second station is under the best sign: it has no sign, and its small dot is not drawn either
    expect(clearDots([dotAt(100, 100), dotAt(110, 80)], REACH, taken)).toEqual([true, false])
  })
})

describe('the name on a region bubble', () => {
  it('is the whole name, on one line or two', () => {
    expect(regionLabel('Estrie')).toBe('Estrie')
    expect(regionLabel('Capitale-Nationale')).toBe('Capitale-Nationale')
    expect(regionLabel('Saguenay-Lac-Saint-Jean')).toBe('Saguenay-Lac-Saint-Jean')
    expect(regionLabel('Abitibi-Témiscamingue')).toBe('Abitibi-Témiscamingue')
  })
  it('is cut before its first hyphen only when even two lines cannot hold it', () => {
    expect(regionLabel('Gaspésie-Îles-de-la-Madeleine')).toBe('Gaspésie')
    expect(regionLabel('Gaspésie–Îles-de-la-Madeleine')).toBe('Gaspésie')
  })
})
