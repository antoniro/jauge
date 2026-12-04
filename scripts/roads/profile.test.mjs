import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CLASSES, carWay, parseMaxspeed, stopsCars } from './profile.mjs'

test('roads a car cannot use are left out', () => {
  for (const tags of [
    { highway: 'footway' },
    { highway: 'track' },
    { highway: 'residential', access: 'private' },
    { highway: 'residential', motor_vehicle: 'no' },
    { highway: 'service', service: 'parking_aisle' },
    { highway: 'service', service: 'driveway' },
    { highway: 'tertiary', construction: 'major' },
    { highway: 'residential', area: 'yes' },
    { highway: 'primary', oneway: 'reversible' },
    { highway: 'unclassified', smoothness: 'impassable' },
  ])
    assert.equal(carWay(tags), null, JSON.stringify(tags))
})

test('the most specific access tag wins', () => {
  assert.ok(carWay({ highway: 'residential', access: 'no', motor_vehicle: 'yes' }))
  assert.equal(carWay({ highway: 'residential', access: 'yes', motorcar: 'no' }), null)
  // no through traffic is still a street people live on
  assert.ok(carWay({ highway: 'residential', access: 'destination' }))
})

test('access for one direction makes a two-way street one-way', () => {
  // Rue des Irlandais, Québec: access:backward=no
  assert.equal(carWay({ highway: 'residential', 'access:backward': 'no' }).oneway, 1)
  assert.equal(carWay({ highway: 'residential', 'motor_vehicle:forward': 'no' }).oneway, -1)
})

test('read_osm.py keeps every tag the rules read, the ones for one direction too', () => {
  const kept = new Set(
    [
      ...readFileSync(new URL('read_osm.py', import.meta.url), 'utf8')
        .match(/WAY_KEYS = \(([^)]*)\)/)[1]
        .matchAll(/'([^']+)'/g),
    ].map((m) => m[1]),
  )
  const read = new Set()
  // every key carWay looks at, both ways (an empty tag set makes it look at all of them)
  for (const tags of [{ highway: 'residential' }, { highway: 'residential', oneway: '-1' }])
    carWay(new Proxy(tags, { get: (t, key) => (read.add(key), t[key]) }))
  assert.deepEqual(
    [...read].filter((key) => !kept.has(key)),
    [],
  )
})

test('one-ways: tagged, reversed, and implied on motorways and roundabouts', () => {
  assert.equal(carWay({ highway: 'residential' }).oneway, 0)
  assert.equal(carWay({ highway: 'residential', oneway: 'yes' }).oneway, 1)
  assert.equal(carWay({ highway: 'residential', oneway: '-1' }).oneway, -1)
  assert.equal(carWay({ highway: 'motorway' }).oneway, 1)
  assert.equal(carWay({ highway: 'motorway', oneway: 'no' }).oneway, 0)
  assert.equal(carWay({ highway: 'primary', junction: 'roundabout' }).oneway, 1)
  assert.equal(carWay({ highway: 'residential', oneway: 'yes', 'oneway:motor_vehicle': 'no' }).oneway, 0)
})

test('speeds: by road type, else 80 % of the posted limit, capped by the surface', () => {
  assert.deepEqual(carWay({ highway: 'motorway' }), { cls: 0, oneway: 1, speed: 90, rate: 90 })
  assert.equal(carWay({ highway: 'residential' }).speed, 25)
  assert.equal(carWay({ highway: 'motorway', maxspeed: '100' }).speed, 80)
  assert.equal(carWay({ highway: 'secondary', maxspeed: '90', surface: 'gravel' }).speed, 40)
  assert.equal(carWay({ highway: 'secondary', maxspeed: '90', 'maxspeed:advisory': '50' }).speed, 40)
  assert.equal(CLASSES[carWay({ highway: 'living_street' }).cls], 'living_street')
})

test('narrow, alternating and side roads are avoided when choosing, but driven at their speed', () => {
  assert.deepEqual(carWay({ highway: 'service', service: 'alley' }), { cls: 13, oneway: 0, speed: 15, rate: 7.5 })
  assert.equal(carWay({ highway: 'unclassified', lanes: '1' }).rate, 12.5)
  assert.equal(carWay({ highway: 'unclassified', lanes: '1', oneway: 'yes' }).rate, 25)
  assert.equal(carWay({ highway: 'tertiary', side_road: 'yes' }).rate, 32)
})

test('posted limits as numbers, units or kinds of road', () => {
  assert.equal(parseMaxspeed('50'), 50)
  assert.equal(parseMaxspeed('50 km/h'), 50)
  assert.equal(Math.round(parseMaxspeed('30 mph')), 48)
  assert.equal(parseMaxspeed('CA:urban'), 50)
  assert.equal(parseMaxspeed('CA-QC:rural'), 90)
  assert.equal(parseMaxspeed('none'), null)
})

test('bollards and blocks stop cars; gates, tolls and lowered kerbs do not', () => {
  assert.equal(stopsCars({ barrier: 'bollard' }), true)
  assert.equal(stopsCars({ barrier: 'block' }), true)
  assert.equal(stopsCars({ barrier: 'bollard', bollard: 'rising' }), false)
  assert.equal(stopsCars({ barrier: 'gate' }), false)
  assert.equal(stopsCars({ barrier: 'toll_booth' }), false)
  assert.equal(stopsCars({ barrier: 'kerb', kerb: 'lowered' }), false)
  assert.equal(stopsCars({ barrier: 'gate', access: 'private' }), true)
  assert.equal(stopsCars({ barrier: 'bollard', motor_vehicle: 'yes' }), false)
  assert.equal(stopsCars({ highway: 'traffic_signals' }), false)
})
