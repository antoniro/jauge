import { describe, expect, it } from 'vitest'
import type { Choices, Looking } from '../domain/looking'
import { show } from '../domain/looking'
import type { Place } from '../domain/places'
import type { Station } from '../domain/station'
import { HERE, station } from '../testing/stations'
import type { Screen } from './screen'
import * as on from './screen'

const choices = {
  fuel: 'R' as const,
  fillLitres: 50,
  consumption: 8,
  consumptionMode: 'average' as const,
  consumptionSplit: null,
  radiusKm: null,
  detourCounted: 'roundTrip' as const,
}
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
const around = (these: Station[]) => ({ stations: these, ...choices })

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
    const next = on.pick(screen, shownOn(screen), 's3', around(stations))
    expect(next).toMatchObject({ selectedId: 's3', listOpen: false, looking: atPosition })
  })

  it('makes it the reference when it has no card', () => {
    const screen = screenAt(atPosition, { selectedId: 's3' })
    const next = on.pick(screen, shownOn(screen), 's13', around(stations))
    expect(next.looking).toEqual({ ...atPosition, referenceId: 's13' })
    expect(next.selectedId).toBeNull() // a picked reference is the first card
  })

  it('in an overview, makes it the starting point', () => {
    const screen = screenAt(atPlace)
    expect(on.pick(screen, shownOn(screen), 's5', around(stations)).looking).toEqual({ ...atPlace, startId: 's5' })
  })

  it('in an overview, closes the details that were open on a row: the ranking starts folded', () => {
    const screen = screenAt(atPlace, { selectedId: 's5', unfolded: true })
    const next = on.pick(screen, shownOn(screen), 's5', around(stations))
    expect(next).toMatchObject({ looking: { ...atPlace, startId: 's5' }, selectedId: null, unfolded: false })
  })

  it('in a place, moves the starting point to a station that has no card', () => {
    const screen = screenAt({ ...atPlace, startId: 's0' })
    expect(on.pick(screen, shownOn(screen), 's13', around(stations)).looking).toEqual({ ...atPlace, startId: 's13' })
  })

  it('keeps an unfolded card unfolded on the next station', () => {
    const screen = screenAt(atPosition, { unfolded: true })
    expect(on.pick(screen, shownOn(screen), 's3', around(stations)).unfolded).toBe(true)
  })

  it('does nothing when nothing is shown', () => {
    const screen = screenAt({ at: 'nowhere' })
    expect(on.pick(screen, shownOn(screen), 's3', around(stations))).toBe(screen)
  })
})

describe('looking at a station on a wide screen', () => {
  const overview = show(stations, atPlace, choices)

  it('selects it, and changes neither the reference nor the starting point', () => {
    const screen = screenAt({ ...atPosition, referenceId: 's3' })
    const next = on.inspect(screen, 's13', 's3')
    expect(next.selectedId).toBe('s13')
    expect(next.looking).toBe(screen.looking)
    // ranked too low for a card of its own, it gets one while it is selected
    const shown = show(stations, next.looking, choices, next.selectedId)
    expect(on.activeStation(shown, next.selectedId)).toBe('s13')
    const place = on.inspect(screenAt(atPlace), 's3', 's0')
    expect(place).toMatchObject({ selectedId: 's3', looking: atPlace })
  })

  it('closes the details open on another station, and leaves its own as they are', () => {
    const reading = screenAt(atPosition, { selectedId: 's2', unfolded: true })
    expect(on.inspect(reading, 's4', 's2')).toMatchObject({ selectedId: 's4', unfolded: false })
    expect(on.inspect(reading, 's2', 's2')).toMatchObject({ selectedId: 's2', unfolded: true })
    expect(on.inspect(screenAt(atPosition), 's4', 's0').unfolded).toBe(false)
  })

  it('its details open only when asked, select it, and close when asked again', () => {
    const open = on.toggleDetails(screenAt(atPosition), 's4', 's0')
    expect(open).toMatchObject({ selectedId: 's4', unfolded: true })
    expect(on.toggleDetails(open, 's4', 's4')).toMatchObject({ selectedId: 's4', unfolded: false })
    // asked on another station while these are open: they open there instead
    expect(on.toggleDetails(open, 's5', 's4')).toMatchObject({ selectedId: 's5', unfolded: true })
  })

  it('in an overview the cheapest station is the one looked at until another is selected', () => {
    expect(overview.kind === 'overview' && overview.stations[0].id).toBe('s0')
    expect(on.activeStation(overview, null)).toBe('s0')
    expect(on.activeStation(overview, 's5')).toBe('s5')
    expect(on.activeStation(overview, 'elsewhere')).toBe('s0')
    expect(on.activeStation({ kind: 'nothing' }, 's5')).toBeNull()
  })

  it('a station selected in an overview stays selected while it is listed there', () => {
    const screen = screenAt(atPlace, { selectedId: 's5', unfolded: true })
    expect(on.forgetHiddenSelection(screen, overview)).toBe(screen)
    const without = show(
      stations.filter((s) => s.id !== 's5'),
      atPlace,
      choices,
    )
    expect(on.forgetHiddenSelection(screen, without)).toMatchObject({ selectedId: null, unfolded: false })
  })

  it('the price report opened there is about the station looked at', () => {
    const screen = on.openSheet(screenAt(atPlace), 'report', on.activeStation(overview, null))
    expect(on.reported(screen, stations, 'R')).toMatchObject({ station: { id: 's0' }, price: 140 })
  })
})

describe('a station more than 50 km from the position', () => {
  // like a Québec City station tapped from downtown Montreal, about 240 km away
  const québec = station('québec', 1.3, 139.9, { address: '1 rue Principale, Québec', region: 'Capitale-Nationale' })
  const neighbour = station('neighbour', 1.31, 141.9, {
    address: '9 rue Principale, Québec',
    region: 'Capitale-Nationale',
  })
  const all = [...stations, québec, neighbour]

  it('tapped, becomes the starting point in its town, like a place chosen by hand', () => {
    const screen = screenAt(atPosition, { selectedId: 's3' })
    const next = on.pick(screen, show(all, screen.looking, choices), 'québec', around(all))
    expect(next.looking).toMatchObject({ at: 'place', startId: 'québec', place: { name: 'Québec' } })
    expect(next.selectedId).toBeNull()
    const shown = show(all, next.looking, choices)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    // savings are measured from it: nobody is credited with 480 km of driving there and back
    expect(shown.start).toBe(québec)
    expect(shown.reference.station.id).toBe('québec')
    expect(Math.min(...shown.list.map((r) => r.detourCents))).toBeGreaterThanOrEqual(0)
    expect(shown.list.every((r) => r.km <= 50)).toBe(true)
  })

  it('made the reference with "Ma référence" does the same', () => {
    const next = on.makeReference(screenAt(atPosition), 'québec', around(all))
    expect(next.looking).toMatchObject({ at: 'place', startId: 'québec' })
  })

  it('released, gives the overview of its town', () => {
    const next = on.dropReference(on.makeReference(screenAt(atPosition), 'québec', around(all)))
    expect(next.looking).toMatchObject({ at: 'place', startId: null, place: { name: 'Québec' } })
  })
})

describe('"Partir d\'ici" around a position', () => {
  // a station the person drives past anyway, closer than any limit: it was only the reference until now
  const onTheWay = station('onTheWay', 0.05, 139.9, { address: '5 boul. Taschereau, Brossard', region: 'Montérégie' })
  const all = [...stations, onTheWay]

  it('makes the station the starting point in its town: the driving to closer stations is no longer counted as saved', () => {
    const picked = on.makeReference(screenAt(atPosition), 'onTheWay', around(all))
    expect(picked.looking).toMatchObject({ at: 'position', referenceId: 'onTheWay' })
    const next = on.startFrom(picked, 'onTheWay', around(all))
    expect(next.looking).toMatchObject({ at: 'place', startId: 'onTheWay', place: { name: 'Brossard' } })
    const shown = show(all, next.looking, choices)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    expect(shown.start).toBe(onTheWay)
    expect(Math.min(...shown.list.map((r) => r.detourCents))).toBeGreaterThanOrEqual(0)
  })
})

describe('a starting point in a place', () => {
  it('left out of the stations (no Costco card) gives the overview, and does not come back with the station', () => {
    const started = screenAt({ ...atPlace, startId: 'near' }, { unfolded: true })
    const without = stations.filter((s) => s.id !== 'near')
    // its card, open in front, folds rather than become another station's
    expect(on.forgetMissingStart(started, without)).toMatchObject({ looking: atPlace, unfolded: false })
    // still there, without the fuel chosen: kept, for when that fuel comes back
    const unpriced = stations.map((s) => (s.id === 'near' ? { ...s, prices: {} } : s))
    expect(on.forgetMissingStart(started, unpriced)).toBe(started)
  })
})

describe('a station in the countryside, where the closest one is already more than 50 km away', () => {
  // like 47.26, -71.86: the closest station 51,1 km away by road, Saint-Raymond at 52,4 km
  const at = (id: string, km: number, price: number) => station(id, km / 1.3 / 111.195, price)
  const all = [at('closest', 51.1, 150), at('saintRaymond', 52.4, 149.9), at('beyond', 77.3, 130)]

  it('becomes the reference like any other, as long as it is no farther than the closest one plus the radius', () => {
    const next = on.makeReference(screenAt(atPosition), 'saintRaymond', around(all))
    expect(next.looking).toEqual({ ...atPosition, referenceId: 'saintRaymond' })
    const shown = show(all, next.looking, choices)
    expect(shown.kind === 'ranking' && shown.referencePicked).toBe(true)
  })
  it('farther, becomes the starting point', () => {
    expect(on.makeReference(screenAt(atPosition), 'beyond', around(all)).looking.at).toBe('place')
  })

  it('picked, then ignored once the radius is made smaller, is forgotten: setting it back does not bring it back', () => {
    // 60 km: within 51,1 + 25 km with the radius on Auto, past 51,1 + 5 km with 5 km
    const these = [...all, at('sixty', 60, 145)]
    const five = { ...choices, radiusKm: 5 }
    const isPicked = (screen: Screen, chosen: Choices = choices) => {
      const shown = show(these, screen.looking, chosen)
      return shown.kind === 'ranking' && shown.referencePicked
    }
    const picked = on.makeReference(screenAt(atPosition), 'sixty', around(these))
    expect(isPicked(picked)).toBe(true)
    expect(isPicked(picked, five)).toBe(false)
    const forgotten = on.forgetIgnoredPick(picked, show(these, picked.looking, five))
    expect(forgotten.looking).toEqual(atPosition)
    expect(isPicked(forgotten)).toBe(false)
    // one the ranking still uses stays
    expect(on.forgetIgnoredPick(picked, show(these, picked.looking, choices))).toBe(picked)
  })

  it('released and unfolded, then past the limit once the radius is made smaller, is let go: its card folds, and no other station takes its place', () => {
    const these = [...all, at('sixty', 60, 145)]
    const five = { ...choices, radiusKm: 5 }
    const released = on.unfold(on.dropReference(on.makeReference(screenAt(atPosition), 'sixty', around(these))), null)
    expect(released).toMatchObject({ selectedId: 'sixty', unfolded: true })
    // with the radius on Auto its card stays in front
    expect(on.forgetHiddenSelection(released, show(these, released.looking, choices, 'sixty'))).toBe(released)
    // with 5 km it is past the limit and has no card: the open card would otherwise silently become another's
    const shown = show(these, released.looking, five, 'sixty')
    expect(shown.kind === 'ranking' && shown.cards.some((r) => r.station.id === 'sixty')).toBe(false)
    const letGo = on.forgetHiddenSelection(released, shown)
    expect(letGo).toMatchObject({ selectedId: null, unfolded: false })
    // putting the radius back brings the first card in front, folded, not the station let go
    const back = show(these, letGo.looking, choices, letGo.selectedId)
    expect(on.frontCard(back, letGo.selectedId)).toBe(0)
  })

  it('picked, is forgotten as well once a fuel it does not sell is chosen', () => {
    const picked = on.makeReference(screenAt(atPosition), 'saintRaymond', around(all))
    const diesel = all.map((s) => (s.id === 'saintRaymond' ? s : { ...s, prices: { ...s.prices, D: 160 } }))
    const shown = show(diesel, picked.looking, { ...choices, fuel: 'D' })
    expect(on.forgetIgnoredPick(picked, shown).looking).toEqual(atPosition)
  })

  it('picked, is forgotten at once, without waiting for the ranking, once a fuel it does not sell is chosen', () => {
    const picked = on.makeReference(screenAt(atPosition), 'saintRaymond', around(all))
    const diesel = all.map((s) => (s.id === 'saintRaymond' ? s : { ...s, prices: { ...s.prices, D: 160 } }))
    expect(on.forgetUnpricedPick(picked, diesel, 'D').looking).toEqual(atPosition)
    // nor once new prices come without it
    expect(
      on.forgetUnpricedPick(
        picked,
        diesel.filter((s) => s.id !== 'saintRaymond'),
        'R',
      ).looking,
    ).toEqual(atPosition)
    // with a price, it waits for the ranking: only that one knows whether it is too far to drive for
    expect(on.forgetUnpricedPick(picked, diesel, 'R')).toBe(picked)
    // and before any price has arrived, there is nothing to judge it by
    expect(on.forgetUnpricedPick(picked, [], 'D')).toBe(picked)
  })

  it('selected, is let go at once, without waiting for the ranking, once new prices come without its price', () => {
    const selected = { ...on.select(screenAt(atPosition), 'saintRaymond'), unfolded: true }
    const without = all.map((s) => (s.id === 'saintRaymond' ? { ...s, prices: {} } : s))
    expect(on.forgetUnpricedSelection(selected, without, 'R')).toMatchObject({ selectedId: null, unfolded: false })
    expect(on.forgetUnpricedSelection(selected, all, 'R')).toBe(selected)
    expect(on.forgetUnpricedSelection(selected, [], 'R')).toBe(selected)
  })

  it('picked, is forgotten as well when nothing can be ranked: a fuel nobody sells shows no ranking at all', () => {
    const picked = on.makeReference(screenAt(atPosition), 'saintRaymond', around(all))
    const shown = show(all, picked.looking, { ...choices, fuel: 'D' })
    expect(shown.kind).toBe('nothing')
    const forgotten = on.forgetIgnoredPick(picked, shown)
    expect(forgotten.looking).toEqual(atPosition)
    // back on regular, the closest station is the reference again
    const back = show(all, forgotten.looking, choices)
    expect(back.kind === 'ranking' && back.reference.station.id).toBe('closest')
  })
})

describe('"Ma référence"', () => {
  it('with a position, changes the reference only', () => {
    const next = on.makeReference(screenAt(atPosition, { selectedId: 's3' }), 's3', around(stations))
    expect(next.looking).toEqual({ ...atPosition, referenceId: 's3' })
  })
  it('in a place, moves the starting point with it', () => {
    const next = on.makeReference(screenAt({ ...atPlace, startId: 's0' }), 's3', around(stations))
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
  it('brings the first card back in front', () => {
    expect(on.changeFuel(screenAt(atPosition, { selectedId: 's3' }), 's0').selectedId).toBeNull()
  })
  it('closes a report about the old price, and holds the first card for the new fuel in front', () => {
    const next = on.changeFuel(screenAt(atPosition, { selectedId: 's3', sheet: 'report' }), 's0')
    expect(next).toMatchObject({ selectedId: 's0', sheet: null })
  })
  it('leaves the settings open', () => {
    expect(on.changeFuel(screenAt(atPosition, { sheet: 'settings' }), 's0').sheet).toBe('settings')
  })
  it('with a card unfolded, holds the first card for the new fuel in front', () => {
    const next = on.changeFuel(screenAt(atPosition, { selectedId: 's3', unfolded: true }), 's0')
    expect(next).toMatchObject({ selectedId: 's0', unfolded: true })
  })
})

describe('looking somewhere else', () => {
  it('forgets the selection and closes whatever was open', () => {
    expect(on.lookAt(atPlace)).toEqual(on.firstScreen(atPlace, false))
  })
})

describe('unfolding a card', () => {
  it('closes the list, so the card is never hidden behind it', () => {
    expect(on.unfold(screenAt(atPosition, { listOpen: true }), 's0')).toMatchObject({ unfolded: true, listOpen: false })
  })
})

describe('the station being read', () => {
  // like Sainte-Martine: two stations at the same price on either side, and a 200 m move changes which one is best
  const ref = station('ref', 0.0009, 150)
  const northern = station('northern', 0.02, 148)
  const southern = station('southern', -0.02, 148)
  const all = [ref, northern, southern]
  const southOfHere: Looking = { ...atPosition, position: { lat: HERE.lat - 0.0001, lon: HERE.lon } }
  const inFront = (screen: Screen) => {
    const shown = show(all, screen.looking, choices, screen.selectedId)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    return shown.cards[on.frontCard(shown, screen.selectedId)].station.id
  }
  const twoHundredMetresNorth = { lat: HERE.lat + 0.0018, lon: HERE.lon }

  it('changes with the position while nothing is open', () => {
    const screen = screenAt(southOfHere)
    expect(inFront(screen)).toBe('southern')
    expect(inFront(on.move(screen, twoHundredMetresNorth))).toBe('northern')
  })
  it('stays in front once its details are open', () => {
    const screen = on.unfold(screenAt(southOfHere), 'southern')
    expect(inFront(on.move(screen, twoHundredMetresNorth))).toBe('southern')
  })
  it('stays in front once its price report is open', () => {
    const screen = on.openSheet(screenAt(southOfHere), 'report', 'southern')
    expect(screen.sheet).toBe('report')
    expect(inFront(on.move(screen, twoHundredMetresNorth))).toBe('southern')
  })
  it('stays in front once another fuel is chosen with the details open', () => {
    // the same two stations on either side for super
    const both = all.map((s) => ({ ...s, prices: { ...s.prices, S: s.prices.R! + 30 } }))
    const superChoices = { ...choices, fuel: 'S' as const }
    const inFrontForSuper = (screen: Screen) => {
      const shown = show(both, screen.looking, superChoices, screen.selectedId)
      if (shown.kind !== 'ranking') throw new Error('nothing ranked')
      return shown.cards[on.frontCard(shown, screen.selectedId)].station.id
    }
    const opened = on.unfold(screenAt(southOfHere), 'southern')
    const first = show(both, southOfHere, superChoices)
    const switched = on.changeFuel(opened, first.kind === 'ranking' ? first.cards[0].station.id : null)
    expect(inFrontForSuper(switched)).toBe('southern')
    expect(inFrontForSuper(on.move(switched, twoHundredMetresNorth))).toBe('southern')
  })
  it('is what the price report stays about, whatever comes in front since', () => {
    const screen = on.openSheet(screenAt(southOfHere), 'report', 'southern')
    expect(on.reported(screen, all, 'R')?.station.id).toBe('southern')
    const elsewhere = on.select(screen, 'northern')
    expect(on.reported(elsewhere, all, 'R')?.station.id).toBe('southern')
    // new prices without regular at that station: the report closes rather than move to another one
    const withoutIt = all.map((s) => (s.id === 'southern' ? { ...s, prices: {} } : s))
    expect(on.reported(screen, withoutIt, 'R')).toBeNull()
    expect(
      on.reported(
        screen,
        all.filter((s) => s.id !== 'southern'),
        'R',
      ),
    ).toBeNull()
  })
  it('is not chosen by opening another sheet', () => {
    expect(on.openSheet(screenAt(southOfHere), 'settings', 'southern').selectedId).toBeNull()
  })
})

describe('the price report', () => {
  it("stays open in a place when new prices take the starting point's price away, back to the overview", () => {
    const screen = on.openSheet(screenAt({ ...atPlace, startId: 's0' }, { selectedId: 's3' }), 'report', 's3')
    const withoutStart = stations.map((s) => (s.id === 's0' ? { ...s, prices: {} } : s))
    expect(show(withoutStart, screen.looking, choices).kind).toBe('overview')
    expect(on.reported(screen, withoutStart, 'R')).toMatchObject({ station: { id: 's3' }, price: 143 })
  })

  it('stays open about a station whose card was only there because it was selected, once another is', () => {
    // a station beyond the radius, whose card is kept while it is selected
    const beyond = station('beyond', 0.2, 139)
    const all = [...stations, beyond]
    const screen = on.openSheet(screenAt(atPosition, { selectedId: 'beyond' }), 'report', 'beyond')
    const elsewhere = on.select(screen, 's2')
    const shown = show(all, elsewhere.looking, choices, elsewhere.selectedId)
    expect(shown.kind === 'ranking' && [...shown.cards, ...shown.list].some((r) => r.station.id === 'beyond')).toBe(
      false,
    )
    expect(on.reported(elsewhere, all, 'R')).toMatchObject({ station: { id: 'beyond' }, price: 139 })
  })
})

describe('the position taken back while it is followed', () => {
  it('is no longer used, and the place search opens', () => {
    const next = on.positionRefused(
      screenAt({ ...atPosition, referenceId: 's3' }, { selectedId: 's3', unfolded: true }),
    )
    expect(next).toEqual({ ...on.firstScreen({ at: 'nowhere' }, false), sheet: 'place' })
    expect(shownOn(next)).toEqual({ kind: 'nothing' })
  })
  it('changes nothing in a place chosen by hand', () => {
    const screen = screenAt({ ...atPlace, startId: 's2' })
    expect(on.positionRefused(screen)).toBe(screen)
  })
  it('is no longer used either when "Ma position" is refused before the follower notices', () => {
    const screen = screenAt({ ...atPosition, referenceId: 's3' }, { unfolded: true })
    expect(on.notLocated(screen, true)).toEqual(on.positionRefused(screen))
  })
  it('stays when the device only could not find it, and the place search opens', () => {
    const screen = screenAt(atPosition, { unfolded: true })
    expect(on.notLocated(screen, false)).toEqual({ ...screen, sheet: 'place' })
    expect(on.notLocated(screenAt(atPlace), true)).toEqual({ ...screenAt(atPlace), sheet: 'place' })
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

  it('drops a reference they picked once they are more than 50 km from it: the closest station is the reference again', () => {
    const screen = screenAt({ ...atPosition, referenceId: 's5' })
    const shownBefore = shownOn(screen)
    expect(shownBefore.kind === 'ranking' && shownBefore.referencePicked).toBe(true)
    // 60 km north, a new town with its own stations
    const there = [station('there', 60 / 111.195 + 0.001, 150), station('cheaper', 60 / 111.195 + 0.01, 147)]
    const moved = on.move(screen, north(60))
    const shown = show([...stations, ...there], moved.looking, choices)
    if (shown.kind !== 'ranking') throw new Error('nothing ranked')
    expect(shown.referencePicked).toBe(false)
    expect(shown.reference.station.id).toBe('there')
    expect(shown.list.every((r) => r.detourCents >= 0)).toBe(true)
  })

  it('drops it for good: driving back toward it does not bring it back', () => {
    // picked 49 km away by road, it is past 50 km once they go 1 km the other way: the ranking from there drops it
    const far = station('far', 49 / 1.3 / 111.195, 140)
    const all = [...stations, far]
    const picked = screenAt({ ...atPosition, referenceId: 'far' })
    const moved = on.move(picked, north(-1))
    const away = on.forgetIgnoredPick(moved, show(all, moved.looking, choices))
    expect(away.looking).toEqual({ ...atPosition, position: north(-1), referenceId: null })
    const back = on.move(away, HERE)
    expect(back.looking).toEqual(atPosition)
    const shown = show(all, back.looking, choices)
    expect(shown.kind === 'ranking' && shown.reference.station.id).toBe('near')
  })

  it('asked for again with "Ma position", keeps the reference they picked unless it is now too far', () => {
    const far = station('far', 49 / 1.3 / 111.195, 140)
    const all = [...stations, far]
    const picked = screenAt({ ...atPosition, referenceId: 'far' }, { sheet: 'place' })
    expect(on.locate(picked, north(0.5))).toEqual({
      ...picked,
      looking: { ...atPosition, position: north(0.5), referenceId: 'far' },
      sheet: null,
    })
    const located = on.locate(picked, north(-1))
    expect(on.forgetIgnoredPick(located, show(all, located.looking, choices)).looking).toMatchObject({
      referenceId: null,
    })
    expect(on.locate(screenAt(atPlace), HERE)).toEqual(on.lookAt(atPosition))
  })

  it('changes nothing in a place chosen by hand', () => {
    const screen = screenAt({ ...atPlace, startId: 's2' })
    expect(on.move(screen, north(2))).toBe(screen)
  })
})

describe('waiting for road distances', () => {
  const position = { lat: 45.46, lon: -73.46 }
  const moved = { lat: 45.47, lon: -73.46 }
  const place = { name: 'Brossard', lat: 45.45, lon: -73.46, bounds: [-73.5, 45.4, -73.4, 45.5] as Place['bounds'] }

  it('keeps ranking from where the person was, with what they picked since', () => {
    const now: Looking = { at: 'position', position: moved, referenceId: 'b' }
    expect(on.holding(now, { at: 'position', position, referenceId: null })).toEqual({ ...now, position })
  })

  it('ranks nothing yet when nothing was ranked', () => {
    expect(on.holding({ at: 'position', position, referenceId: null }, { at: 'nowhere' })).toEqual({
      at: 'nowhere',
    })
  })

  it('keeps the overview of a place while the station tapped there waits', () => {
    const now: Looking = { at: 'place', place, startId: 'a' }
    expect(on.holding(now, { at: 'place', place, startId: null })).toEqual({ ...now, startId: null })
  })

  it('keeps the place while "Ma position" waits', () => {
    const inPlace: Looking = { at: 'place', place, startId: 'a' }
    expect(on.holding({ at: 'position', position, referenceId: null }, inPlace)).toBe(inPlace)
  })

  it('holds nothing for a station tapped away from the position, or another place', () => {
    const inPlace: Looking = { at: 'place', place, startId: 'a' }
    expect(on.holding(inPlace, { at: 'position', position, referenceId: null })).toBe(inPlace)
    const elsewhere: Looking = { at: 'place', place: { ...place, name: 'Laval' }, startId: 'a' }
    expect(on.holding(elsewhere, { at: 'place', place, startId: null })).toBe(elsewhere)
  })
})
