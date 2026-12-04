// Which roads a car may use, in which direction, and how fast: the rules a GPS app follows to pick the fastest
// route, so that our road distances match the ones Google Maps or Waze give after "Y aller".
//
// The speeds and rules are those of OSRM's car profile (profiles/car.lua and profiles/lib/way_handlers.lua,
// https://github.com/Project-OSRM/osrm-backend, BSD 2-Clause licence, © Project OSRM contributors), cut down to what
// a junction-to-junction graph can use. Left out: turn costs and turn restrictions (they need a search over turns,
// not junctions), and the time and size limits (height, weight, conditional access). See docs/adr/0008.

/** Road types a car can use, in the order of their code in the tiles (src/app/roads/tile.ts). */
export const CLASSES = [
  'motorway',
  'motorway_link',
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
  'unclassified',
  'residential',
  'living_street',
  'service',
]

/** OSRM car.lua: km/h by road type, when nothing says otherwise. */
export const SPEEDS = {
  motorway: 90,
  motorway_link: 45,
  trunk: 85,
  trunk_link: 40,
  primary: 65,
  primary_link: 30,
  secondary: 55,
  secondary_link: 25,
  tertiary: 40,
  tertiary_link: 20,
  unclassified: 25,
  residential: 25,
  living_street: 10,
  service: 15,
}

/** OSRM: a posted limit is not the speed driven; it is taken at 80 %. */
const SPEED_REDUCTION = 0.8
/** OSRM: limits written as a kind of road ("CA:urban") rather than a number. */
const MAXSPEED_DEFAULT = { urban: 50, rural: 90, trunk: 110, motorway: 130 }
/** OSRM: the most a surface, a track grade or a road's smoothness lets a car drive, in km/h. */
const SURFACE_SPEEDS = {
  cement: 80,
  compacted: 80,
  fine_gravel: 80,
  paving_stones: 60,
  metal: 60,
  bricks: 60,
  grass: 40,
  wood: 40,
  sett: 40,
  grass_paver: 40,
  gravel: 40,
  unpaved: 40,
  ground: 40,
  dirt: 40,
  pebblestone: 40,
  tartan: 40,
  cobblestone: 30,
  clay: 30,
  earth: 20,
  stone: 20,
  rocky: 20,
  sand: 20,
  mud: 10,
}
const TRACKTYPE_SPEEDS = { grade1: 60, grade2: 40, grade3: 30, grade4: 25, grade5: 20 }
const SMOOTHNESS_SPEEDS = { intermediate: 80, bad: 40, very_bad: 20, horrible: 10, very_horrible: 5, impassable: 0 }

/** OSRM: who may use a road, most specific first. */
const ACCESS_KEYS = ['motorcar', 'motor_vehicle', 'vehicle', 'access']
const ACCESS_BLACKLIST = new Set([
  'no',
  'agricultural',
  'forestry',
  'emergency',
  'psv',
  'customers',
  'private',
  'delivery',
])
/**
 * OSRM lets a route start or end on these, never pass through. Without a search that can tell the ends of a route
 * from its middle, they are left out, except "destination" (no through traffic), which ordinary streets often carry.
 */
const RESTRICTED = new Set(['private', 'delivery', 'customers'])
/** OSRM: service roads closed to cars. Parking aisles, driveways and drive-throughs are left out to keep tiles small. */
const SERVICE_LEFT_OUT = new Set([
  'emergency_access',
  'parking_aisle',
  'parking',
  'driveway',
  'drive-through',
  'drive-thru',
])
/** OSRM: how much less a route likes these service roads (its speed is multiplied by this to choose, not to drive). */
const SERVICE_PENALTIES = { alley: 0.5 }
const SIDE_ROAD_MULTIPLIER = 0.8
const NARROW_PENALTY = 0.5
const ALTERNATING_PENALTY = 0.4
/** OSRM: construction=* values that still leave the road open. */
const CONSTRUCTION_OPEN = new Set(['no', 'widening', 'minor'])

/** OSRM: barriers a car gets through (a gate opens, a toll is paid). Any other barrier stops it. */
const BARRIERS_PASSED = new Set([
  'cattle_grid',
  'border_control',
  'toll_booth',
  'sally_port',
  'gate',
  'lift_gate',
  'no',
  'entrance',
  'height_restrictor',
  'arch',
])
/** OSRM: seconds lost at each traffic light. */
export const TRAFFIC_LIGHT_SECONDS = 2

/**
 * The speed from which a road counts as highway driving for fuel, in km/h of our driving speed (a posted 80 km/h
 * or more): Natural Resources Canada's highway test is "open highway and rural road driving" at 78 km/h on
 * average, its city test stop-and-go traffic at 34 km/h. See docs/roads.md.
 */
export const HIGHWAY_FROM_KMH = 60

/** "50", "50 km/h", "30 mph", "CA:urban" → km/h; null when it says nothing usable ("none", "signals"). */
export function parseMaxspeed(value) {
  if (value == null) return null
  const text = String(value).trim().toLowerCase()
  const number = /^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh|kph)?$/.exec(text)
  if (number) {
    const n = parseFloat(number[1]) * (number[2] === 'mph' ? 1.609344 : 1)
    return n > 0 ? n : null
  }
  const kind = /^[a-z]{2}(?:-[a-z]{2})?:([a-z]+)/.exec(text)
  return kind ? (MAXSPEED_DEFAULT[kind[1]] ?? null) : null
}

/** The first of `keys` the way sets for this direction: `key:forward` (or `key:backward`) before `key`. */
function directional(tags, keys, direction) {
  for (const key of keys) {
    const value = tags[`${key}:${direction}`] ?? tags[key]
    if (value != null) return value
  }
  return undefined
}

/**
 * What a car can do on an OpenStreetMap way, from its tags, or null when it cannot use it at all.
 *   cls      index in CLASSES
 *   oneway   0 both ways, 1 only along the way's direction, -1 only against it
 *   speed    how fast it is driven, km/h (decides what counts as highway driving for fuel)
 *   rate     the speed a route is chosen by, km/h: `speed` with OSRM's penalties for narrow, alternating, side and
 *            service roads
 */
export function carWay(tags) {
  const highway = tags.highway
  const cls = CLASSES.indexOf(highway)
  if (cls < 0) return null
  // OSRM blocked_ways: areas, reversible one-ways, impassable or closed roads
  if (tags.area === 'yes' || tags.oneway === 'reversible') return null
  if (tags.impassable === 'yes' || tags.status === 'impassable') return null
  if (tags.construction != null && !CONSTRUCTION_OPEN.has(tags.construction)) return null
  if (tags.proposed != null) return null
  if (tags.route === 'ferry' || tags.route === 'shuttle_train') return null
  if (highway === 'service' && SERVICE_LEFT_OUT.has(tags.service)) return null

  // OSRM access, per direction
  const forwardAccess = directional(tags, ACCESS_KEYS, 'forward')
  const backwardAccess = directional(tags, ACCESS_KEYS, 'backward')
  const closed = (access) => access != null && (ACCESS_BLACKLIST.has(access) || RESTRICTED.has(access))
  let forward = !closed(forwardAccess)
  let backward = !closed(backwardAccess)

  // OSRM oneway: the most specific tag, then the implied one-ways (motorways, roundabouts)
  const oneway =
    tags['oneway:motorcar'] ?? tags['oneway:motor_vehicle'] ?? tags['oneway:vehicle'] ?? tags.oneway ?? undefined
  if (oneway === '-1' || oneway === 'reverse') forward = false
  else if (oneway === 'yes' || oneway === '1' || oneway === 'true') backward = false
  else if (
    oneway !== 'no' &&
    (highway === 'motorway' || tags.junction === 'roundabout' || tags.junction === 'circular')
  )
    backward = false
  if (!forward && !backward) return null

  // OSRM speed, maxspeed (the advisory one first), then the surface
  const limit = parseMaxspeed(
    directional(
      tags,
      ['maxspeed:advisory', 'maxspeed', 'source:maxspeed', 'maxspeed:type'],
      forward ? 'forward' : 'backward',
    ),
  )
  let speed = limit ? limit * SPEED_REDUCTION : SPEEDS[highway]
  for (const [table, key] of [
    [SURFACE_SPEEDS, 'surface'],
    [TRACKTYPE_SPEEDS, 'tracktype'],
    [SMOOTHNESS_SPEEDS, 'smoothness'],
  ]) {
    const cap = table[tags[key]]
    if (cap != null) speed = Math.min(speed, cap)
  }
  if (!(speed > 0)) return null

  // OSRM penalties: they change which route is chosen, not how fast it is driven
  const width = parseFloat(tags.width)
  const lanes = parseFloat(tags.lanes)
  const bothWays = forward && backward
  const penalty = Math.min(
    SERVICE_PENALTIES[tags.service] ?? 1,
    width <= 3 || (lanes <= 1 && bothWays) ? NARROW_PENALTY : 1,
    oneway === 'alternating' ? ALTERNATING_PENALTY : 1,
    tags.side_road === 'yes' || tags.side_road === 'rotary' ? SIDE_ROAD_MULTIPLIER : 1,
  )
  return { cls, oneway: bothWays ? 0 : forward ? 1 : -1, speed, rate: speed * penalty }
}

/** Does this node stop a car (a bollard, a block, a closed access)? OSRM car.lua, process_node. */
export function stopsCars(tags) {
  // as on ways: a node closed to the public (a private gate) stops a car too; "destination" lets it through
  const access = ACCESS_KEYS.map((key) => tags[key]).find((value) => value != null)
  if (access != null) return ACCESS_BLACKLIST.has(access)
  const barrier = tags.barrier
  if (barrier == null) return false
  if (tags.bollard === 'rising') return false
  if (tags.kerb === 'lowered' || tags.kerb === 'flush') return false
  if (barrier === 'kerb' && tags.highway === 'crossing') return false
  return !BARRIERS_PASSED.has(barrier)
}

/** A traffic light, which costs a few seconds to pass. */
export const isTrafficLight = (tags) => tags.highway === 'traffic_signals'
