import { describe, expect, it } from 'vitest'
import type { Looking } from '../domain/looking'
import { show } from '../domain/looking'
import type { Place } from '../domain/places'
import { HERE, station } from '../testing/stations'
import type { Screen } from './screen'
import * as on from './screen'

const choices = { fuel: 'R' as const, fillLitres: 50, consumption: 8, radiusKm: null }
const many = Array.from({ length: 14 }, (_, i) => station(`s${i}`, 0.002 + i * 0.0001, 140 + i))
const stations = [station('near', 0.001, 150), ...many]
const place: Place = { name: 'Brossard', ...HERE, bounds: [-73.6, 45.4, -73.4, 45.6] }

const atPosition: Looking = { at: 'position', position: HERE, referenceId: null }
const atPlace: Looking = { at: 'place', place, startId: null }
const screenAt = (looking: Looking, more: Partial<Screen> = {}): Screen => ({
  ...on.firstScreen(looking, false),
  ...more,
})
const shownOn = (screen: Screen) => show(stations, screen.looking, choices)

describe('the card in front', () => {
  const shown = show(stations, atPosition, choices)
  it('is the first one until a station is selected', () => {
    expect(on.frontCard(shown, null)).toBe(0)
    expect(on.frontCard(shown, 's2')).toBe(2)
  })
  it('falls back to the first one when the selected station has no card any more', () => {
    expect(on.frontCard(shown, 'gone')).toBe(0)
  })
  it('is none when there are no cards', () => {
    expect(on.frontCard(show(stations, atPlace, choices), null)).toBe(-1)
  })
})

describe('tapping a station', () => {
  it('brings its card forward when it has one, and closes the list', () => {
    const screen = screenAt(atPosition, { listOpen: true })
    const next = on.pick(screen, shownOn(screen), 's3')
    expect(next).toMatchObject({ selectedId: 's3', listOpen: false, looking: atPosition })
  })

  it('makes it the reference when it has no card', () => {
    const screen = screenAt(atPosition, { selectedId: 's3' })
    const next = on.pick(screen, shownOn(screen), 's13')
    expect(next.looking).toEqual({ ...atPosition, referenceId: 's13' })
    expect(next.selectedId).toBeNull() // a picked reference is the first card
  })

  it('in an overview, makes it the starting point', () => {
    const screen = screenAt(atPlace)
    expect(on.pick(screen, shownOn(screen), 's5').looking).toEqual({ ...atPlace, startId: 's5' })
  })

  it('in a place, moves the starting point to a station that has no card', () => {
    const screen = screenAt({ ...atPlace, startId: 's0' })
    expect(on.pick(screen, shownOn(screen), 's13').looking).toEqual({ ...atPlace, startId: 's13' })
  })

  it('keeps an unfolded card unfolded on the next station', () => {
    const screen = screenAt(atPosition, { unfolded: true })
    expect(on.pick(screen, shownOn(screen), 's3').unfolded).toBe(true)
  })

  it('does nothing when nothing is shown', () => {
    const screen = screenAt({ at: 'nowhere' })
    expect(on.pick(screen, shownOn(screen), 's3')).toBe(screen)
  })
})

describe('"Ma référence"', () => {
  it('with a position, changes the reference only', () => {
    const next = on.makeReference(screenAt(atPosition, { selectedId: 's3' }), 's3')
    expect(next.looking).toEqual({ ...atPosition, referenceId: 's3' })
  })
  it('in a place, moves the starting point with it', () => {
    const next = on.makeReference(screenAt({ ...atPlace, startId: 's0' }), 's3')
    expect(next.looking).toEqual({ ...atPlace, startId: 's3' })
  })
})

describe('releasing the reference', () => {
  it('with a position, goes back to the closest station and stays on the station released', () => {
    const next = on.dropReference(screenAt({ ...atPosition, referenceId: 's3' }, { unfolded: true }))
    expect(next.looking).toEqual(atPosition)
    expect(next).toMatchObject({ selectedId: 's3', unfolded: true })
  })
  it('a reference from beyond the radius keeps its card in front, compared with the closest station', () => {
    // about 24 km away, with the radius set to 10 km
    const far = station('far', 0.166, 135)
    const all = [...stations, far]
    const choices10 = { ...choices, radiusKm: 10 }
    const picked = screenAt({ ...atPosition, referenceId: 'far' })
    expect(show(all, picked.looking, choices10).kind === 'ranking').toBe(true)
    const released = on.dropReference(picked)
    const shown = show(all, released.looking, choices10, released.selectedId)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    const front = shown.cards[on.frontCard(shown, released.selectedId)]
    expect(front.station.id).toBe('far')
    expect(front.isReference).toBe(false)
    expect(shown.reference.station.id).toBe('near')
    expect(front.priceCents).toBe(750) // 15 cents a litre cheaper than the closest, on 50 L
    // it is not in the list, which still only holds what is within 10 km
    expect(shown.list.some((r) => r.station.id === 'far')).toBe(false)
    // once another station is selected, it has no card any more
    const moved = on.select(released, 's1')
    const after = show(all, moved.looking, choices10, moved.selectedId)
    expect(after.kind === 'ranking' && after.cards.some((r) => r.station.id === 'far')).toBe(false)
  })
  it('a reference ranked too low for a card keeps one too', () => {
    // dearer than every other: once released, it ranks last of 15, past the twelve cards
    const dear = [...stations, station('dear', 0.0015, 190)]
    const released = on.dropReference(screenAt({ ...atPosition, referenceId: 'dear' }))
    const shown = show(dear, released.looking, choices, released.selectedId)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    expect(shown.list.findIndex((r) => r.station.id === 'dear')).toBeGreaterThanOrEqual(12)
    expect(shown.cards[on.frontCard(shown, released.selectedId)].station.id).toBe('dear')
  })
  it('in a place, goes back to the overview', () => {
    const next = on.dropReference(screenAt({ ...atPlace, startId: 's3' }, { unfolded: true, sheet: 'report' }))
    expect(next).toEqual(on.firstScreen(atPlace, false))
  })
})

describe('switching fuel', () => {
  it('brings the first card back in front, and closes a report about the old price', () => {
    const next = on.changeFuel(screenAt(atPosition, { selectedId: 's3', sheet: 'report', unfolded: true }))
    expect(next).toMatchObject({ selectedId: null, sheet: null, unfolded: true })
  })
  it('leaves the settings open', () => {
    expect(on.changeFuel(screenAt(atPosition, { sheet: 'settings' })).sheet).toBe('settings')
  })
})

describe('looking somewhere else', () => {
  it('forgets the selection and closes whatever was open', () => {
    expect(on.lookAt(atPlace)).toEqual(on.firstScreen(atPlace, false))
  })
})

describe('unfolding a card', () => {
  it('closes the list, so the card is never hidden behind it', () => {
    expect(on.unfold(screenAt(atPosition, { listOpen: true }))).toMatchObject({ unfolded: true, listOpen: false })
  })
})

describe('Escape', () => {
  it('closes one thing at a time: the sheet, then the card, then the list', () => {
    let screen = screenAt(atPosition, { sheet: 'report', unfolded: true, listOpen: true })
    screen = on.closeTopLayer(screen)
    expect(screen).toMatchObject({ sheet: null, unfolded: true, listOpen: true })
    screen = on.closeTopLayer(screen)
    expect(screen).toMatchObject({ unfolded: false, listOpen: true })
    screen = on.closeTopLayer(screen)
    expect(screen.listOpen).toBe(false)
    expect(on.closeTopLayer(screen)).toBe(screen)
  })
})

describe('"Chercher ici"', () => {
  const spot: Place = { name: 'Chambly', lat: 45.45, lon: -73.29, bounds: [-73.3, 45.4, -73.2, 45.5] }
  it('remembers where the map says the person is looking', () => {
    expect(on.wander(screenAt(atPosition), spot).away).toBe(spot)
  })
  it('changes nothing when the map says the same again', () => {
    const screen = screenAt(atPosition, { away: spot })
    expect(on.wander(screen, { ...spot })).toBe(screen)
    expect(on.wander(screenAt(atPosition), null).away).toBeNull()
  })
})

describe('the person moving', () => {
  const north = (km: number) => ({ lat: HERE.lat + km / 111.195, lon: HERE.lon })

  it('moves the starting point once they have gone far enough', () => {
    const moved = on.move(screenAt(atPosition), north(2))
    expect(moved.looking).toEqual({ ...atPosition, position: north(2) })
  })

  it('ignores the small wobble of a position under 150 m', () => {
    const screen = screenAt(atPosition)
    expect(on.move(screen, north(0.1))).toBe(screen)
  })

  it('never drops the reference they picked, nor the card in front or what is open', () => {
    const screen = screenAt({ ...atPosition, referenceId: 's5' }, { selectedId: 's3', unfolded: true, listOpen: true })
    const moved = on.move(screen, north(2))
    expect(moved).toEqual({ ...screen, looking: { at: 'position', position: north(2), referenceId: 's5' } })
    const shown = shownOn(moved)
    expect(shown.kind === 'ranking' && shown.reference.station.id).toBe('s5')
  })

  it('changes nothing in a place chosen by hand', () => {
    const screen = screenAt({ ...atPlace, startId: 's2' })
    expect(on.move(screen, north(2))).toBe(screen)
  })
})
