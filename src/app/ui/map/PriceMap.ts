// The map of stations and prices. MapLibre is driven from this file and from no other:
// the rest of the app only says what to show (stations, signs, a position) and where to look.
//
// What the map shows depends on how far out it is zoomed (docs/design/behaviour.md, "The map"):
//   near    a price on every station: solid signs for those that have a card, light tags for the others
//           (from close up, or as soon as the screen holds few enough stations to read them all)
//   area    dots and one bubble per town with its lowest price (per named part of a big town, several towns
//           together from further out), plus the solid signs: all of them up close, from further out only the
//           best, the reference and the selected one
//   region  the whole province: one bubble per administrative region with its lowest price, and no sign at all
// Every station selling the fuel has a small dot where it is, at every zoom; wherever signs are shown, the best
// fill-up's is, and everything else makes way for it.
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { AreaPrice } from '../../domain/areas'
import {
  minWeightAt,
  oneOfEachName,
  outranks,
  reachKmAt,
  regionPrices,
  townPrices,
  weightiestFirst,
  winsOver,
} from '../../domain/areas'
import type { Bounds, Place } from '../../domain/places'
import { middle } from '../../domain/places'
import { estimatedKm, straightKm } from '../../domain/ranking'
import type { Fuel, Point, Station } from '../../domain/station'
import { TOWN_PARTS } from '../../domain/townParts'
import { mapLoading } from '../../state/mapLoading'
import type { Pointed, Spot } from '../../state/pointed'
import { clamp } from '../clamp'
import type { Box } from './declutter'
import {
  QUIET_LIFT,
  asideFrom,
  bubbleBox,
  claim,
  claimEach,
  clearDots,
  dotBody,
  dotBox,
  dotOrder,
  free,
  liftOver,
  placeSigns,
  positionBox,
  quietBox,
  regionLabel,
  sureBubbleBox,
} from './declutter'
import type { LabelLayer } from './labels'
import { labelsOnScreen, nearestLabel, placeLabelLayers } from './labels'
import type { Tag } from './markers'
import { areaBubble, priceSign, repriceBubble, sync } from './markers'
import { cssColour, recolour, styleUrl, withoutPatterns } from './style'

maplibregl.setWorkerUrl(workerUrl)

type Band = 'near' | 'area' | 'region'
/** Further out than this the map shows the whole province: only there do administrative regions say anything. */
const REGIONS_BELOW_ZOOM = 7
/**
 * From this zoom the map is about a town and what is around it. Further out it shows a good part of the province:
 * the person's stations would pile up on one spot, so only the best, the reference and the selected one keep their
 * sign, and every price is never shown, however few stations the screen holds.
 */
const LOCAL_FROM_ZOOM = 9.3
const EVERY_PRICE_FROM_ZOOM = 12.2
/**
 * Between those two zooms, every station shows its price as soon as the screen holds few enough of them to read
 * (a phone screen, or the countryside). While the person moves the map, it goes back to town bubbles only once
 * the screen holds clearly more, so the map doesn't flicker between the two at the edge (`updateBand`). The same
 * margin holds while the app glides the camera somewhere; once there, the view it landed on decides alone.
 */
const EVERY_PRICE_UP_TO = 55
const AREA_FROM = 70
const bandAt = (zoom: number, inView: number, now: Band | null): Band => {
  if (zoom < REGIONS_BELOW_ZOOM) return 'region'
  if (zoom >= EVERY_PRICE_FROM_ZOOM) return 'near'
  if (zoom < LOCAL_FROM_ZOOM) return 'area'
  return inView <= (now === 'near' ? AREA_FROM - 1 : EVERY_PRICE_UP_TO) ? 'near' : 'area'
}
/** Town bubbles are grouped again every half zoom level: in between, the groups stay as they are. */
const stepOf = (zoom: number) => Math.floor(zoom * 2) / 2

/**
 * What the map shows before the person says where to look, and before any price has arrived: the St. Lawrence
 * valley, where most stations are. The one place the map knows of by itself.
 */
const FIRST_VIEW: Bounds = [-74.9, 45, -70.8, 47.2]

const MAX_QUIET_TAGS = 80
const MAX_AREA_BUBBLES = 90
/** The cheapest first, and always in the same order: two bubbles at the same price never swap places. */
const cheapestFirst = (a: { price: number; key: string }, b: { price: number; key: string }) =>
  a.price - b.price || (a.key < b.key ? -1 : 1)
/** Town bubbles are kept ready this far past the edges of the screen (px), so that they slide in with the map. */
const AREA_MARGIN = 90
/**
 * A town bubble slides at most this far from its spot to stay clear of a sign or of a bubble that wins over it, in
 * px: about as far as it reaches.
 */
const BUBBLE_ASIDE = 48
/** Town bubbles keep at least this much map between them, in px: packed side by side they covered the whole screen. */
const BUBBLES_APART = 40
/** And light tags this far: a tag stands above its station, so it would otherwise appear already inside the screen. */
const QUIET_MARGIN = 40

/** "Chercher ici" is offered once the starting point is off screen and at least this far from the middle of the map. */
const AWAY_KM = 1.5
/** A station this close to the starting point is the starting point (a station tapped in a place). */
const SAME_SPOT_KM = 0.08
/**
 * Who moved the camera, given with each move the app makes: the app itself (a station, a place or the person
 * framed), or the person through it (a bubble they tapped). A move with neither, and without the `originalEvent`
 * of the person's own drag, wheel or pinch, is the window changing size.
 */
type MovedBy = { by?: 'app' | 'person' }
const BY_APP: MovedBy = { by: 'app' }
const BY_PERSON: MovedBy = { by: 'person' }
/**
 * A flight to another town takes this much longer than a glide nearby: it rises and comes down. Always a set time:
 * MapLibre's own, worked out from the distance, jumps when it would be too long.
 */
const FLY_LONGER = 1.6

/** When the person and a station cannot be framed together, the person is shown at least this close. */
const TOWN_ZOOM = 11
/** A place is never shown closer than this, however small it is. */
const OVERVIEW_ZOOM = 13.2
/** A station looked at where nothing is ranked (the overview of a place) is shown at least this close. */
const STATION_ZOOM = 13.6
/**
 * A station pointed at from the column that the map does not show: its price waits at the edge of the map, this far
 * inside what the controls and the column leave clear, in px.
 */
const EDGE_TAG = { beside: 40, above: 8, below: 26 }

/** While the map moves, what it shows (which bubbles, which tags) is worked out again this often, in ms. */
const REDRAW_MS = 100
/**
 * A glide waits for the page to draw a frame in less than this, in ms, before it starts, but never longer than
 * CALM_WAIT_MS. What a tap sets off (cards coming in, the list closing) takes the first frames after it; a glide
 * started under that work would have run half its course before its first frame, and seem to jump there.
 */
const CALM_FRAME_MS = 40
const CALM_WAIT_MS = 400
/**
 * While the app glides the camera somewhere, the prices and the bubbles step off the map: moved with it, each of
 * them cost the page work every frame, and a slow phone dropped most of the glide's frames. They fade out in this
 * time, in ms (styles/map.css), then leave the page until the camera stops.
 */
const STOW_MS = 130
/**
 * Once it stops, they come back one after the other, from the station in front outwards, over this long, in ms, in
 * a few waves: each wave costs a slow phone a frame of work.
 */
const RETURN_SPREAD_MS = 180
const RETURN_WAVES = 3
/** A move smaller than this (px across, or zoom levels) is not worth taking them off for: they move with it. */
const STOW_FROM_PX = 40
const STOW_FROM_ZOOM = 0.2
/**
 * Nor is a glide that stays this close in, from a town and its surroundings (TOWN_ZOOM) inwards, at both ends: the
 * map holds few prices and bubbles there, and they move with it. A flight rises on the way, and they step off.
 */
const STAY_FROM_ZOOM = TOWN_ZOOM
/** Waits for a moment when the page has nothing else to do; where the browser cannot say, a short while. */
const whenIdle = (run: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 50)

/** How big the small dot of a station is, in px from its middle, at a few zooms: in between, in proportion. */
const DOT_RADIUS: [zoom: number, radius: number][] = [
  [6, 1.5],
  [12, 4.5],
  [15, 7],
]
/** The outline that keeps those dots apart from the map, in px. Two of them are never closer than that. */
const DOT_OUTLINE = 1.5
function dotRadiusAt(zoom: number) {
  const next = DOT_RADIUS.findIndex(([at]) => at > zoom)
  if (next === 0) return DOT_RADIUS[0][1]
  if (next < 0) return DOT_RADIUS.at(-1)![1]
  const [[from, small], [to, big]] = [DOT_RADIUS[next - 1], DOT_RADIUS[next]]
  return small + ((zoom - from) / (to - from)) * (big - small)
}
/** A small dot that is left out fades away in this time, in ms, and comes back as fast. */
const DOT_FADE_MS = 160
/** Small dots are sorted out this far past the edges of the screen, in px: none changes as it comes in. */
const DOT_MARGIN = 24

/** Air kept between the button for the map's credits and the nearest bubble or tag, in px. */
const CREDITS_AIR = 4

/** A tap on a bubble steps in at least this many zoom levels: its group breaks apart into smaller ones. */
const STEP_IN = 1.25
/** It does not step in closer than this by itself: here every station shows its price. */
const STEP_IN_UP_TO = 13

/**
 * Air kept between what the map frames and what covers it, in px. Above: the tallest sign (the reference's, 52 px)
 * stands on its station, and the controls' cover keeps room for it (layout, `signRoom`). Below: the cards' label
 * rises 14 px above them. Beside: a sign is wider than its station.
 */
const ROOM = { above: 34, below: 34, beside: 64 }

/** Which of the solid signs stand out. */
interface Marks {
  bestId?: string
  referenceId?: string
  selectedId?: string
}

interface View {
  /** the starting point, when there is one */
  start: Point | null
  selected: Station | null
  /**
   * the station the selected one's card is compared with ("vs" on it): the reference, unless the selected station is
   * the reference itself. Its sign is framed too.
   */
  compared: Station | null
  /** what to show when no station is selected */
  bounds: Bounds | null
  /** how much of the map the controls, the cards and the list cover on each side, in px */
  cover: { top: number; bottom: number; left: number }
}

const lngLat = (p: Point): [number, number] => [p.lon, p.lat]
/** What a view asks the camera to show, whatever the starting point: the station, or failing that the bounds. */
const subjectOf = ({ selected, bounds }: Pick<View, 'selected' | 'bounds'>) =>
  JSON.stringify(selected ? selected.id : bounds)
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const NO_FEATURES = { type: 'FeatureCollection' as const, features: [] }

/** A gentle arc between two points: there is no routing service, so the line does not pretend to follow the roads. */
function arc(from: Point, to: Point): [number, number][] {
  const dLon = to.lon - from.lon
  const dLat = to.lat - from.lat
  const bendLon = (from.lon + to.lon) / 2 - dLat * 0.22
  const bendLat = (from.lat + to.lat) / 2 + dLon * 0.11
  const STEPS = 32
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS
    const u = 1 - t
    return [
      u * u * from.lon + 2 * u * t * bendLon + t * t * to.lon,
      u * u * from.lat + 2 * u * t * bendLat + t * t * to.lat,
    ]
  })
}

export class PriceMap {
  /** A station was tapped. */
  onPick: (id: string) => void = () => {}
  /**
   * The person moved the map until the starting point left the screen: where they are looking now.
   * null once the starting point is back in view.
   */
  onAway: (place: Place | null) => void = () => {}
  /**
   * Is the person where the map last put them? True once it has framed them; false as soon as they move the map,
   * or drive out of the part of it left clear.
   */
  onCentred: (centred: boolean) => void = () => {}
  /** The mouse came onto a station's price (its sign or its tag), or left it. */
  onPointed: (id: string | null) => void = () => {}
  /** Where the station pointed at is on the map, each time that changes; null when none is. */
  onSpot: (spot: Spot | null) => void = () => {}

  private readonly map: maplibregl.Map
  private readonly box: HTMLElement
  /**
   * How big the map is, in px, as MapLibre last measured it: read again only when it changes size. Read from the
   * page while the map moves, it made the browser lay the whole page out again, several times a frame.
   */
  private size = { width: 0, height: 0 }
  /** what was asked for before the base map was ready; null once it is */
  private waiting: (() => void)[] | null = []
  private labelLayers: LabelLayer[] = []
  private band: Band | null = null
  /** the town bubbles of each zoom step (`stepOf`), worked out the first time the map is at that step */
  private readonly areas = new Map<number, AreaPrice[]>()

  private stations: Station[] = []
  /** the middle of the stations: the latitude town bubbles are sized for, and where regions are counted from */
  private middle: Point = { lat: 0, lon: 0 }
  private fuel: Fuel = 'R'
  /** the stations with a small dot (all that sell the fuel): those with a card first, then the cheapest first */
  private dotted: Station[] = []
  /** how much of each small dot is drawn, from 0 to 1, and what it is going to; those not listed are drawn whole */
  private readonly dotFades = new Map<string, { now: number; to: number }>()
  private fadingSince: number | null = null
  /** the stations with a solid sign, most important first */
  private signed: string[] = []
  private marks: Marks = {}
  private start: Point | null = null
  private cover = { top: 0, bottom: 0, left: 0 }
  private padding = { top: 0, bottom: 0, left: 0, right: 0 }

  private readonly signs = new Map<string, Tag>()
  private readonly quietTags = new Map<string, Tag>()
  private readonly areaBubbles = new Map<string, Tag>()
  /** what each town or region bubble stands for right now: a tap on it frames that */
  private shownAreas = new Map<string, AreaPrice>()
  private shownRegions = new Map<string, AreaPrice>()
  /** where the button for the map's credits is, on the map: bubbles and tags keep clear of it */
  private credits: Box | null = null
  private drawnAt = 0
  /** how far the signs are lifted off their stations, in px: clear of the stations' small dots at this zoom */
  private lift = 0
  private readonly regionBubbles = new Map<string, Tag>()
  private position: Point | null = null
  private positionDot: maplibregl.Marker | null = null
  private centred = false

  /** the last move was the person's (their own drag, zoom or tapped bubble), not the app's: a resize leaves it as it is */
  private movedByHand = false
  /** the camera is moving, whoever moves it */
  private moving = false
  /** how many times the person has moved the map themselves (a drag, a zoom) */
  private handMoves = 0
  /** the camera has been put somewhere once: from then on it glides instead of jumping */
  private placed = false
  /** a glide asked for, waiting for a calm frame to start (`glide`), and whether one is waiting */
  private pendingGlide = 0
  private waitingToGlide = false
  /**
   * The prices and bubbles while the app glides the camera (`stow`): fading out, off the page, or neither. The
   * selected station's sign and the best one's stay ("kept"): two signs cost the glide nothing.
   */
  private stowed: 'fading' | 'off' | null = null
  private stowTimer = 0
  /** set while the prices and bubbles are put back: those made meanwhile wait to come in their turn ("held") */
  private holding = false
  /** which working out of the town bubbles ahead of time is the current one (`workOutAreas`) */
  private areasTurn = 0
  /** what the camera was last put on (`subjectOf`), and whether it is still there: the person has not moved it since */
  private framed = ''
  private asPlaced = false
  /** the person asked to see something before the prices arrived */
  private owed = false
  /** the station pointed at (`pointAt`), and the price lit up for it: its own, or one put there meanwhile */
  private pointed: Pointed | null = null
  private lit: { id: string; el: HTMLElement; temp: maplibregl.Marker | null } | null = null
  /** the price the mouse is on */
  private under: HTMLElement | null = null

  constructor(box: HTMLElement, dark: boolean) {
    this.box = box
    this.map = new maplibregl.Map({
      container: box,
      bounds: FIRST_VIEW,
      attributionControl: { compact: true },
      // the map is never rotated or tilted
      pitchWithRotate: false,
      dragRotate: false,
      // the tiles of the zoom levels crossed on the way keep coming: the map fills in gradually as it zooms, instead
      // of all at once at the end
      cancelPendingTileRequestsWhileZooming: false,
    })
    this.map.touchZoomRotate.disableRotation()
    const measure = () => (this.size = { width: box.clientWidth, height: box.clientHeight })
    measure()
    // before anything else that listens: what follows a change of size reads the new one
    this.map.on('resize', measure)
    this.map.setStyle(styleUrl(dark), { transformStyle: withoutPatterns })
    // how far the map has come, for the gauge shown while it loads on first opening (ui/MapLoader)
    mapLoading.reached('code')
    this.map.once('style.load', () => mapLoading.reached('style'))
    this.map.on('idle', () => mapLoading.idle(true))
    this.map.on('dataloading', () => mapLoading.idle(false))
    this.map.on('movestart', () => mapLoading.idle(false))
    // listened to from the start: the person can move the map while it is still loading
    this.map.on('movestart', (e) => {
      this.moving = true
      const { by } = e as MovedBy
      if (by) this.movedByHand = by === 'person'
      // a move the person made themselves (a window that changes size also "moves" the map, and is not one)
      if ('originalEvent' in e && e.originalEvent) {
        // a glide still waiting to start would take the map from under the person's finger
        cancelAnimationFrame(this.pendingGlide)
        this.waitingToGlide = false
        // the prices come back at once: they move with the person's finger
        this.unstow()
        this.movedByHand = true
        this.handMoves++
        // the camera is where they put it: from then on it glides from there
        this.placed = true
        this.letGo()
      }
    })
    // before what is drawn is worked out again for that end (`ready`)
    this.map.on('moveend', () => (this.moving = false))
    this.map.on('load', () => this.ready(dark))
  }

  destroy() {
    // any dot still fading stops there, and a glide still waiting never starts
    this.dotFades.clear()
    cancelAnimationFrame(this.pendingGlide)
    clearTimeout(this.stowTimer)
    this.areasTurn++
    this.map.remove()
  }

  /** Every station selling the fuel, the ones that get a solid sign, and which of those are the best, the reference, the selected. */
  show(stations: Station[], fuel: Fuel, signs: Station[], marks: Marks) {
    this.whenReady(() => {
      const signed = signs.map((s) => s.id)
      const same = stations === this.stations && fuel === this.fuel && signed.join() === this.signed.join()
      if (!same) {
        const pricesChanged = stations !== this.stations || fuel !== this.fuel
        this.stations = stations
        if (stations.length) {
          this.middle = { lat: middle(stations.map((s) => s.lat)), lon: middle(stations.map((s) => s.lon)) }
        }
        this.fuel = fuel
        this.signed = signed
        if (pricesChanged) {
          this.areas.clear()
          if (stations.length) this.workOutAreas()
        }
        this.drawDots()
        sync(this.signs, new Map(signs.map((s) => [s.id, { station: s, price: s.prices[fuel]! }])), (sign) =>
          this.pin(
            this.pointable(
              priceSign(sign.station, sign.price, false, () => this.onPick(sign.station.id)),
              sign.station.id,
            ),
            sign.station,
          ),
        )
        if (pricesChanged) this.drawRegionPrices()
        this.draw()
        if (stations.length) mapLoading.reached('prices')
      }
      this.marks = marks
      for (const [id, { el }] of this.signs) {
        el.classList.toggle('best', id === marks.bestId)
        el.classList.toggle('on', id === marks.selectedId)
        el.classList.toggle('ref', id === marks.referenceId)
      }
      // gliding: what was just made, or is no longer the selected or best sign, stays off the map until it stops
      if (this.stowed) this.keep()
      this.declutter()
    })
  }

  /** The "you are here" dot. Only a position given by the device gets one. */
  showPosition(position: Point | null) {
    this.whenReady(() => {
      this.positionDot?.remove()
      this.positionDot = null
      this.position = position
      if (!position) return this.setCentred(false)
      const el = document.createElement('div')
      el.className = 'position-dot'
      this.positionDot = this.pin(el, position, 'center')
      // they drove on while the map stayed: once out of what it shows, it is no longer centred on them
      if (this.centred && !this.map.isMoving() && !this.inClearPart(position)) this.setCentred(false)
      // no other dot touches theirs
      this.declutter()
    })
  }

  /**
   * What the map is about: the starting point, the selected station (a dotted line joins them) and what covers it.
   * `camera` says what the person asked of the map, if anything.
   *   'frame'  they asked to see it (a station selected, a place or "Ma position" chosen, the button back to their
   *            position): the camera goes there, even when it showed the same thing before they moved the map
   *   'widen'  they let go of what the map was showing (a starting point released): the camera only steps back,
   *            where it is, far enough for what comes instead
   *   'stay'   something else changed what is in front (they drove on, new prices, the litres, the fuel, a
   *            setting): the line and the signs follow, and the camera stays where it is
   */
  lookAt(view: View, camera: 'frame' | 'widen' | 'stay') {
    const handMoves = this.handMoves
    this.whenReady(() => {
      // Asked while the map was still loading, and the person has moved it since: their move came last, and the
      // camera stays where they put it (on a slow phone the cards show, and can be dragged over, before the map
      // has loaded and framed them).
      if (this.handMoves !== handMoves) camera = 'stay'
      const { start, selected, cover } = view
      const coverChanged = JSON.stringify(cover) !== JSON.stringify(this.cover)
      // the controls above the map changed size: the button for the credits sits under them
      if (coverChanged) this.measureCredits()
      this.start = start
      this.cover = cover
      this.padding = {
        top: cover.top + ROOM.above,
        bottom: cover.bottom + ROOM.below,
        left: cover.left + ROOM.beside,
        right: ROOM.beside,
      }
      this.map
        .getSource<maplibregl.GeoJSONSource>('route')!
        .setData(
          start && selected
            ? { type: 'Feature', geometry: { type: 'LineString', coordinates: arc(start, selected) }, properties: {} }
            : NO_FEATURES,
        )
      if (camera === 'widen') return this.widen(view)
      // asked before the prices arrived: the answer is framed when they do
      const answering = this.owed && this.stations.length > 0
      // a card unfolded or a panel opened beside the list: what the camera was showing moves clear of it, unless
      // the person has moved the map since, or it is no longer what is in front
      const makingRoom = coverChanged && this.asPlaced && subjectOf(view) === this.framed
      if (camera === 'frame' || answering) this.owed = !this.stations.length
      if (camera === 'frame' || answering || makingRoom) this.frame(view)
    })
  }

  /**
   * Steps back without moving across: zooms out around the middle of what the person is looking at, as far out as
   * the overview that takes the station's place would be shown. Already that far out, or with a station still in
   * front (with a position, the released reference keeps its card), the camera does not move at all.
   */
  private widen({ start, selected, bounds }: View) {
    if ((start && selected) || !bounds) return
    const zoom = this.cameraFor(bounds, OVERVIEW_ZOOM)?.zoom
    if (zoom == null || zoom >= this.map.getZoom()) return
    // no centre and no padding given: the spot in the middle of what was in view stays there
    this.glide({ zoom, duration: reducedMotion() ? 0 : 700, essential: true }, BY_APP)
    // the camera is where the person was looking, not on the overview: it is theirs
    this.asPlaced = false
  }

  /**
   * Puts the camera on the starting point, the selected station and the station its card is compared with; without
   * them, on the bounds, or on the person.
   */
  private frame(view: View) {
    const { start, selected, compared, bounds } = view
    this.framed = subjectOf(view)
    if (start && selected) {
      const pair = new maplibregl.LngLatBounds(lngLat(start), lngLat(start)).extend(lngLat(selected))
      // The station the card says it is compared with ("vs"), when the part of the map left clear has room for all
      // three; the camera zooms out only as far as that takes. Without the room, the two of them.
      const all =
        compared && estimatedKm(start, compared) >= SAME_SPOT_KM
          ? new maplibregl.LngLatBounds(pair.getSouthWest(), pair.getNorthEast()).extend(lngLat(compared))
          : null
      if (estimatedKm(start, selected) >= SAME_SPOT_KM) this.fit([all, pair], 14.2, 850, start)
      // the selected station is the starting point: around it, with the one it is compared with when it can
      else if (!all || !this.fit([all], 14.2, 850)) {
        // stay around it, close enough to read every price
        this.ease({ center: lngLat(selected), zoom: Math.max(this.map.getZoom(), 12.6) }, 800)
      }
    } else if (selected) {
      // a station looked at where nothing is ranked (the overview of a place, on a wide screen): there is no
      // starting point to frame it with, so the map goes to the station, close enough to read the prices around it
      this.ease({ center: lngLat(selected), zoom: Math.max(this.map.getZoom(), STATION_ZOOM) }, 850)
    } else if (bounds) this.fit([bounds], OVERVIEW_ZOOM, 900)
    // a position with nothing ranked around it (the prices are not there yet, or no station sells the fuel)
    else if (this.position) this.centreOn(this.position, OVERVIEW_ZOOM, 850)
    // nowhere to look yet: the valley, in the part of the map left clear
    else if (!this.placed) this.fit([FIRST_VIEW], OVERVIEW_ZOOM, 0)
    this.asPlaced = true
    // with a position, the person is always part of what is framed
    this.setCentred(this.position != null)
  }

  private whenReady(run: () => void) {
    if (this.waiting) this.waiting.push(run)
    else run()
  }

  private ready(dark: boolean) {
    const { map } = this
    mapLoading.reached('base')
    recolour(map, dark)
    this.labelLayers = placeLabelLayers(map)
    // the credits start folded
    const credits = this.box.querySelector('.maplibregl-ctrl-attrib')
    credits?.classList.remove('maplibregl-compact-show')
    const findCredits = () => {
      this.measureCredits()
      this.declutter()
    }
    // they take more room once opened, and move with the window
    credits?.addEventListener('click', () => requestAnimationFrame(findCredits))
    map.on('resize', findCredits)
    this.measureCredits()

    map.addSource('stations', { type: 'geojson', data: NO_FEATURES, promoteId: 'id' })
    map.addLayer({
      id: 'station-dots',
      type: 'circle',
      source: 'stations',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], ...DOT_RADIUS.flat()],
        'circle-color': cssColour('--ink'),
        // a dot that is left out (`sortOutDots`) fades away
        'circle-opacity': ['*', dark ? 0.5 : 0.42, ['coalesce', ['feature-state', 'drawn'], 1]],
        'circle-stroke-width': DOT_OUTLINE,
        'circle-stroke-color': cssColour('--map-land'),
        'circle-stroke-opacity': ['coalesce', ['feature-state', 'drawn'], 1],
      },
    })
    // the dotted line to the selected station, over the dots: it ends on that station's dot, and stays orange there
    map.addSource('route', { type: 'geojson', data: NO_FEATURES })
    map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': cssColour('--accent'), 'line-width': 4, 'line-dasharray': [0.1, 1.9] },
    })

    map.on('click', 'station-dots', (e) => {
      // where two stations are one dot, the one whose dot is drawn
      const ids: string[] = (e.features ?? []).map((feature) => feature.properties.id)
      const id = ids.find((one) => this.dotFades.get(one)?.to !== 0) ?? ids[0]
      if (id) this.onPick(id)
    })
    // While the map moves, MapLibre keeps every marker on its spot; which markers there are is worked out again
    // a few times a second, so bubbles and tags come and go with the finger and not once it has stopped.
    // While the app glides the camera, the prices and bubbles are off the map (`stow`): only the signs that stay
    // are placed again, a few times a second (the selected one shows as it comes into view).
    map.on('move', () => {
      const due = performance.now() - this.drawnAt >= REDRAW_MS
      if (this.stowed) {
        if (due) this.placeKept()
      } else if (due) this.draw()
      else this.declutter()
      this.tellSpot()
    })
    map.on('moveend', () => {
      if (!this.stowed) return this.draw()
      // A glide that takes over from another ends that one first, and one may be waiting for a calm frame: the
      // prices come back once the camera has truly stopped.
      requestAnimationFrame(() => {
        if (!this.map.isMoving() && !this.waitingToGlide) this.unstow()
      })
    })
    // place names are only known once the map has finished drawing them
    map.on('idle', () => this.reportAway())
    // What the map shows, as its west, north, east and south edges. The browser tests measure the map's moves by it:
    // in a place, before a starting point, the map may hold a single sign and nothing else that stays where it is.
    const noteView = () => {
      const view = map.getBounds()
      this.box.dataset.view = [view.getWest(), view.getNorth(), view.getEast(), view.getSouth()].join()
    }
    map.on('move', noteView)
    map.on('resize', noteView)
    noteView()

    const waiting = this.waiting!
    this.waiting = null
    for (const run of waiting) run()
  }

  // ---------- the station pointed at (wide screens) ----------

  /**
   * A station is pointed at, in the column (its row, its card) or on the map itself, or none is any more. Pointed
   * at from the column, its price on the map stands out; one that has no price on the map right now (a dot, or
   * nothing from far out) gets a sign meanwhile. The map never moves for this: it says where the station is
   * (`onSpot`), and keeps saying it while it moves.
   */
  pointAt(pointed: Pointed | null) {
    this.pointed = pointed
    this.whenReady(() => {
      this.light()
      this.tellSpot()
    })
  }

  /** Makes the price of the station pointed at from the column stand out, and no other. */
  private light() {
    // gliding: the prices are off the map, and the one pointed at lights up once they are back
    if (this.stowed) return
    const id = this.pointed?.from === 'column' ? this.pointed.id : null
    const tag = id ? (this.signs.get(id) ?? this.quietTags.get(id)) : undefined
    const own = tag && this.readable(tag.el) ? tag.el : null
    const { lit } = this
    if (lit && lit.id === id && (own ? lit.el === own : lit.temp != null)) return
    lit?.el.classList.remove('hover')
    lit?.temp?.remove()
    this.lit = null
    if (!id) return
    if (own) {
      own.classList.add('hover')
      this.lit = { id, el: own, temp: null }
      return
    }
    const station = this.stations.find((s) => s.id === id)
    const price = station?.prices[this.fuel]
    if (!station || price == null) return
    const el = priceSign(station, price, false, () => this.onPick(id))
    el.classList.add('hover', 'temp')
    el.classList.toggle('best', id === this.marks.bestId)
    this.lit = { id, el, temp: this.pin(el, station) }
  }

  /**
   * Is this price on the map, whole, right now? Not one shrunk to a dot, on its way out, or hidden this far out:
   * over the whole province no station's price is, the best fill-up's included.
   */
  private readable(el: HTMLElement) {
    const { classList } = el
    if (!el.isConnected || ['mini', 'gone', 'leaving', 'entering', 'held'].some((name) => classList.contains(name)))
      return false
    return classList.contains('quiet') ? this.band === 'near' : this.band !== 'region'
  }

  /** Says where the station pointed at is (`onSpot`). */
  private tellSpot() {
    const { pointed } = this
    if (!pointed) return this.onSpot(null)
    if (pointed.from === 'map') {
      // the middle of the top edge of the price the mouse is on (measured on the page: only here, as it forces
      // the page to be laid out again, every frame while the map moves)
      const frame = this.box.getBoundingClientRect()
      const price = this.under?.firstElementChild?.getBoundingClientRect()
      if (!price) return this.onSpot(null)
      const x = price.left + price.width / 2 - frame.left
      const under = price.bottom - frame.top
      return this.onSpot({ ...pointed, x, y: price.top - frame.top, under, outside: false, towards: 90 })
    }
    const station = this.stations.find((s) => s.id === pointed.id)
    if (!station) return this.onSpot(null)
    const { width, height } = this.size
    const { top, bottom, left } = this.cover
    const at = this.map.project(lngLat(station))
    // shown: in what the controls and the column leave clear, not just somewhere under them
    const outside = at.x < left || at.x > width || at.y < top || at.y > height - bottom
    if (!outside) return this.onSpot({ ...pointed, x: at.x, y: at.y, outside, towards: 0 })
    // the nearest spot of the edge of what the controls and the column leave clear
    const x = clamp(at.x, left + EDGE_TAG.beside, Math.max(left, width - EDGE_TAG.beside))
    const y = clamp(at.y, top + EDGE_TAG.above, Math.max(top, height - bottom - EDGE_TAG.below))
    this.onSpot({ ...pointed, x, y, outside, towards: (Math.atan2(at.y - y, at.x - x) * 180) / Math.PI })
  }

  /** A station's price says when the mouse comes onto it and when it leaves. A finger is not a mouse. */
  private pointable(el: HTMLElement, id: string) {
    el.dataset.id = id
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return
      this.under = el
      this.onPointed(id)
    })
    el.addEventListener('pointerleave', () => {
      if (this.under !== el) return
      this.under = null
      this.onPointed(null)
    })
    return el
  }

  /** A price taken off the map while the mouse is on it never says the mouse left: the map says it for it. */
  private dropStalePointer() {
    if (!this.under || this.readable(this.under)) return
    this.under = null
    this.onPointed(null)
  }

  private pin(el: HTMLElement, at: Point, anchor: 'bottom' | 'center' = 'bottom', lift = 0) {
    // made while the prices are being put back after a glide: it comes in its turn with them (`unstow`)
    if (this.holding) el.classList.add('held', 'back')
    return new maplibregl.Marker({ element: el, anchor, offset: [0, -lift], opacity: this.holding ? 0 : 1 })
      .setLngLat(lngLat(at))
      .addTo(this.map)
  }

  // ---------- the prices and bubbles while the app glides the camera ----------

  /** Every price and bubble on the map, or kept off it during a glide. */
  private *tags() {
    yield* this.signs.values()
    yield* this.quietTags.values()
    yield* this.areaBubbles.values()
    yield* this.regionBubbles.values()
  }

  /**
   * The app is about to glide the camera somewhere: the prices and the bubbles fade out, then leave the page until
   * it stops (`unstow`), so that the glide moves only the map, its dots and its line. The person's dot stays, and so
   * do the selected station's sign and the best one's. The fades are MapLibre's own opacity of each marker, which
   * styles/map.css eases: a marker has a layer of its own, so they stay smooth however busy the page is.
   */
  private stow() {
    if (!this.stowed) {
      this.stowed = 'fading'
      this.box.classList.add('stowing')
      this.stowTimer = window.setTimeout(() => {
        this.stowed = 'off'
        this.keep()
      }, STOW_MS)
    }
    // the price lit up for the column, and the one under the mouse, are leaving with the others
    this.lit?.el.classList.remove('hover')
    this.lit?.temp?.remove()
    this.lit = null
    this.keep()
    if (this.under && !this.under.classList.contains('kept')) {
      this.under = null
      this.onPointed(null)
    }
  }

  /** Marks the signs that stay during a glide and fades the others out; once faded, takes those off the page. */
  private keep() {
    const { selectedId, bestId } = this.marks
    for (const [id, { el }] of this.signs) el.classList.toggle('kept', id === selectedId || id === bestId)
    for (const { el, marker } of this.tags()) {
      const kept = el.classList.contains('kept')
      marker.setOpacity(kept ? 1 : 0)
      if (this.stowed === 'off' && el.isConnected && !kept) marker.remove()
    }
    this.placeKept()
  }

  /** Gives the signs that stay during a glide their place where the camera is now (`settleSigns`). */
  private placeKept() {
    this.drawnAt = performance.now()
    this.settleSigns()
  }

  /**
   * The camera has stopped: the prices and the bubbles come back, worked out for where it is now, each growing into
   * place, one after the other from the station in front outwards (from the middle of the map without one).
   */
  private unstow() {
    if (!this.stowed) return
    clearTimeout(this.stowTimer)
    const off = this.stowed === 'off'
    this.stowed = null
    this.box.classList.remove('stowing')
    for (const { el } of this.signs.values()) el.classList.remove('kept')
    if (!off) {
      // still fading out: they fade back in from where they are
      for (const { marker } of this.tags()) marker.setOpacity(1)
      return this.draw()
    }
    this.holding = true
    for (const { el, marker } of this.tags()) {
      if (el.isConnected) continue
      el.classList.add('held', 'back')
      marker.setOpacity(0).addTo(this.map)
    }
    this.draw()
    this.holding = false
    const show = ({ el, marker }: Tag) => {
      el.classList.remove('held')
      marker.setOpacity(1)
    }
    if (reducedMotion()) {
      for (const tag of this.tags()) show(tag)
      return
    }
    const { selectedId } = this.marks
    const selected = selectedId ? this.stations.find((s) => s.id === selectedId) : undefined
    const { width, height } = this.size
    const { top, bottom, left, right } = this.padding
    const from = selected
      ? this.map.project(lngLat(selected))
      : { x: (left + width - right) / 2, y: (top + height - bottom) / 2 }
    const reach = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) || 1
    const waiting = [...this.tags()]
      .filter(({ el }) => el.classList.contains('held'))
      .map((tag) => {
        const { x, y } = this.map.project(tag.marker.getLngLat())
        const wave = Math.round(Math.min(1, Math.hypot(x - from.x, y - from.y) / reach) * RETURN_WAVES)
        return { tag, after: (wave * RETURN_SPREAD_MS) / RETURN_WAVES }
      })
      .sort((a, b) => a.after - b.after)
    if (!waiting.length) return
    const began = performance.now()
    let next = 0
    const step = (now: number) => {
      // gliding again meanwhile: those still waiting stay off with the others
      if (this.stowed) return
      while (next < waiting.length && waiting[next].after <= now - began) show(waiting[next++].tag)
      if (next < waiting.length) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  /**
   * Is the camera going far enough from where it is to take the prices off the map for the way? A small slide (a
   * card unfolding), a glide back onto what is already there, or a glide that stays close in (STAY_FROM_ZOOM) moves
   * them with the map instead.
   */
  private worthStowing({ center, zoom, padding }: maplibregl.EaseToOptions, fly: boolean) {
    const now = this.map.getZoom()
    if (!fly && Math.min(now, zoom ?? now) >= STAY_FROM_ZOOM) return false
    if (zoom != null && Math.abs(zoom - now) >= STOW_FROM_ZOOM) return true
    if (center == null) return false
    const { width, height } = this.size
    const { top = 0, bottom = 0, left = 0, right = 0 } = (padding ?? this.map.getPadding()) as maplibregl.PaddingOptions
    const at = this.map.project(maplibregl.LngLat.convert(center))
    const goal = { x: (left + width - right) / 2, y: (top + height - bottom) / 2 }
    return Math.hypot(at.x - goal.x, at.y - goal.y) >= STOW_FROM_PX
  }

  // ---------- camera ----------

  private ease(camera: maplibregl.EaseToOptions, ms: number) {
    const duration = this.placed && !reducedMotion() ? ms : 0
    this.placed = true
    const options = { ...camera, padding: this.padding, essential: true }
    // gliding there: the tiles of where the camera goes start coming now, not once it is there
    if (duration) this.warmTiles(options)
    // Somewhere else (another town): the camera flies, rising on the way and coming down there, as a maps app
    // does. Gliding straight across at the same zoom would cross country whose tiles are not there, and the map
    // would arrive empty and fill in by blocks. Rising, it shows the few tiles of a wide view, which stay under
    // the closer ones until those arrive.
    if (duration && this.farOff(camera)) {
      this.glide({ ...options, duration: Math.round(duration * FLY_LONGER), curve: 1.42 }, BY_APP, true)
    } else this.glide({ ...options, duration }, BY_APP)
  }

  /**
   * Moves the camera: at once without a duration; otherwise once the page is calm (`whenCalm`), the prices and
   * bubbles stepping off the map for the way when it goes far enough (`stow`).
   */
  private glide(options: maplibregl.FlyToOptions, by: MovedBy, fly = false) {
    cancelAnimationFrame(this.pendingGlide)
    this.waitingToGlide = false
    if (!options.duration) return void this.map.easeTo(options, by)
    if (this.worthStowing(options, fly)) this.stow()
    this.whenCalm(() => (fly ? this.map.flyTo(options, by) : this.map.easeTo(options, by)))
  }

  /**
   * Runs `start` once the page draws its frames on time again (CALM_FRAME_MS) and the prices have left the map
   * (`stow`), or after CALM_WAIT_MS at most. A glide keeps time: one started while the page is busy loses its first
   * frames, and seems to jump.
   */
  private whenCalm(start: () => void) {
    const asked = performance.now()
    // when the frame before began: two frames that began close together came on time
    let last: number | null = null
    const wait = (began: number) => {
      const calm = last != null && began - last < CALM_FRAME_MS && this.stowed !== 'fading'
      last = began
      if (calm || performance.now() - asked >= CALM_WAIT_MS) {
        this.waitingToGlide = false
        start()
      } else this.pendingGlide = requestAnimationFrame(wait)
    }
    this.waitingToGlide = true
    this.pendingGlide = requestAnimationFrame(wait)
  }

  /** Is where the camera goes well out of what the map shows now? */
  private farOff(camera: maplibregl.EaseToOptions) {
    if (camera.center == null) return false
    const at = this.map.project(maplibregl.LngLat.convert(camera.center))
    const { width, height } = this.size
    // how many screens away it is, counted at the zoom the camera ends at: a place in view once the camera has
    // zoomed out to where it goes is not far, the glide shows it all the way
    const screens = Math.max(Math.abs(at.x / width - 0.5), Math.abs(at.y / height - 0.5))
    const zoomedOut = Math.max(0, this.map.getZoom() - (camera.zoom ?? this.map.getZoom()))
    return screens / 2 ** zoomedOut > 1
  }

  /** the tiles already asked for ahead of the camera */
  private readonly warmed = new Set<string>()

  /**
   * Asks for the base map's tiles of where the camera is going before it gets there: the browser keeps them, and
   * they are there, or on their way, when the map asks for them on arrival.
   */
  private warmTiles(camera: maplibregl.EaseToOptions) {
    if (camera.center == null || camera.zoom == null) return
    const { lng, lat } = maplibregl.LngLat.convert(camera.center)
    const { width, height } = this.size
    const { top, bottom, left, right } = this.padding
    for (const name of Object.keys(this.map.getStyle().sources)) {
      const source = this.map.getSource(name)
      if (!(source instanceof maplibregl.VectorTileSource) || !source.tiles?.length) continue
      const tileSize = source.tileSize || 512
      const z = Math.max(0, Math.min(source.maxzoom, Math.floor(camera.zoom + Math.log2(512 / tileSize))))
      const n = 2 ** z
      // where the camera's centre is, in tiles; the middle of the screen is off it by half the padding
      const scale = (n * tileSize) / (512 * 2 ** camera.zoom)
      const sin = Math.sin((lat * Math.PI) / 180)
      const x = ((lng + 180) / 360) * n + ((right - left) / 2) * (scale / tileSize)
      const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n + ((bottom - top) / 2) * (scale / tileSize)
      const halfX = ((width / 2 + tileSize / 4) * scale) / tileSize
      const halfY = ((height / 2 + tileSize / 4) * scale) / tileSize
      const tiles: { url: string; off: number }[] = []
      for (let tx = Math.floor(x - halfX); tx <= Math.floor(x + halfX); tx++) {
        for (let ty = Math.max(0, Math.floor(y - halfY)); ty <= Math.min(n - 1, Math.floor(y + halfY)); ty++) {
          const row = source.scheme === 'tms' ? n - 1 - ty : ty
          const column = ((tx % n) + n) % n
          const url = source.tiles[0].replace('{z}', `${z}`).replace('{x}', `${column}`).replace('{y}', `${row}`)
          tiles.push({ url, off: Math.hypot(tx + 0.5 - x, ty + 0.5 - y) })
        }
      }
      // nearest the middle first, and never more than a screen's worth (a huge window is not worth warming whole)
      tiles.sort((a, b) => a.off - b.off)
      for (const { url } of tiles.slice(0, 40)) {
        if (this.warmed.has(url)) continue
        if (this.warmed.size > 2000) this.warmed.clear()
        this.warmed.add(url)
        // the map's own request then finds it in the browser's cache, or waits for this one
        fetch(url, { mode: 'cors', credentials: 'same-origin' }).catch(() => this.warmed.delete(url))
      }
    }
  }

  /**
   * Frames the first of `choices` that fits in the part of the map left clear (none is skipped). When that part is
   * too thin to frame any (a narrow window with the list and an unfolded card beside the map), the camera centres on
   * `fallback` instead, in what is left clear: the person, so that "Ma position" always shows them. Says whether the
   * camera moved.
   */
  private fit(choices: (maplibregl.LngLatBoundsLike | null)[], maxZoom: number, ms: number, fallback?: Point) {
    // MapLibre remembers its padding, and fitting bounds adds the new padding on top of it: once some is set,
    // it finds no room and gives up. So the camera is worked out with the new padding in place, the old one is
    // put back (`cameraFor`), and camera and padding then glide together.
    for (const bounds of choices) {
      const camera = bounds && this.cameraFor(bounds, maxZoom)
      if (camera) {
        this.ease(camera, ms)
        return true
      }
    }
    if (!fallback) return false
    this.centreOn(fallback, maxZoom, ms)
    return true
  }

  /** The camera that shows `bounds` in the part of the map left clear, if they fit there. */
  private cameraFor(bounds: maplibregl.LngLatBoundsLike, maxZoom: number) {
    const before = this.map.getPadding()
    this.map.setPadding(this.padding)
    const camera = this.map.cameraForBounds(bounds, { maxZoom })
    this.map.setPadding(before)
    return camera
  }

  /** Centres on `at`, in whatever the covers leave clear, without the air kept around: it fits any window. */
  private centreOn(at: Point, maxZoom: number, ms: number) {
    const { width, height } = this.size
    const { top, bottom, left } = this.cover
    // a cover wider (or taller) than the window itself would still not fit: then it is halved until it does
    const fits = (covered: number, size: number) => (covered < size ? 1 : size / 2 / covered)
    const across = fits(left, width)
    const down = fits(top + bottom, height)
    this.padding = { top: top * down, bottom: bottom * down, left: left * across, right: 0 }
    this.ease({ center: lngLat(at), zoom: Math.min(maxZoom, Math.max(this.map.getZoom(), TOWN_ZOOM)) }, ms)
  }

  /**
   * A bubble was tapped: the map steps in around it, and never travels across to somewhere else. It frames the
   * bubble's stations when that is a clear step closer (`atLeast` zoom levels more, or up to `fromZoom`); when
   * they are too spread for that, the bubble and its cheapest station; and when even those are too far apart
   * (a region), it steps in on the bubble itself.
   */
  private stepInto(area: AreaPrice, fromZoom = 0) {
    // the person took the map somewhere: it is theirs, as after a drag
    this.letGo()
    const closer = Math.max(this.map.getZoom() + STEP_IN, fromZoom)
    const [west, south, east, north] = area.bounds
    const spot = lngLat(area)
    const stations = new maplibregl.LngLatBounds([west, south], [east, north]).extend(spot)
    const cheapest = new maplibregl.LngLatBounds(spot, spot).extend(lngLat(area.lowest))
    const camera = [stations, cheapest]
      .map((bounds) => this.cameraFor(bounds, Math.max(STEP_IN_UP_TO, closer)))
      .find((found) => found?.zoom != null && found.zoom >= closer)
    this.glide(
      {
        ...(camera ?? { center: spot, zoom: closer }),
        padding: this.padding,
        duration: reducedMotion() ? 0 : 900,
        essential: true,
      },
      BY_PERSON,
    )
  }

  /** The person took the map somewhere themselves: it is theirs until they ask for something again. */
  private letGo() {
    this.asPlaced = false
    this.owed = false
    this.setCentred(false)
  }

  private setCentred(centred: boolean) {
    if (centred === this.centred) return
    this.centred = centred
    this.onCentred(centred)
  }

  /** Is `at` in the part of the map the controls, the cards and the list leave clear? */
  private inClearPart(at: Point) {
    const { width, height } = this.size
    const { top, bottom, left } = this.cover
    const { x, y } = this.map.project(lngLat(at))
    return x > Math.min(left, width / 2) && x < width && y > top && y < Math.max(height - bottom, top)
  }

  /** Has the person moved the map away from their starting point? Then name what they are looking at. */
  private reportAway() {
    const { start, map } = this
    if (!start || !this.movedByHand || map.getZoom() < LOCAL_FROM_ZOOM) return this.onAway(null)
    const { width, height } = this.size
    const own = map.project(lngLat(start))
    const inView = own.x > 0 && own.x < width && own.y > 0 && own.y < height
    const centre = map.getCenter()
    const middle = { lat: centre.lat, lon: centre.lng }
    if (inView || straightKm(start, middle) < AWAY_KM) return this.onAway(null)

    const label = nearestLabel(labelsOnScreen(this.map, this.labelLayers), map.project(centre), Infinity)
    // what they see of it: the part of the map the controls and the cards leave clear
    const { top, bottom, left, right } = this.padding
    const southWest = map.unproject([left, height - bottom])
    const northEast = map.unproject([width - right, top])
    this.onAway({
      name: label?.name ?? 'Cet endroit',
      ...middle,
      bounds: [southWest.lng, southWest.lat, northEast.lng, northEast.lat],
    })
  }

  // ---------- what is drawn ----------

  /** Finds the button for the map's credits (the round "i", or the line of text it opens into). */
  private measureCredits() {
    const credits = this.box.querySelector('.maplibregl-ctrl-attrib')?.getBoundingClientRect()
    const own = this.box.getBoundingClientRect()
    this.credits = credits?.width
      ? {
          x: credits.left - own.left - CREDITS_AIR,
          y: credits.top - own.top - CREDITS_AIR,
          width: credits.width + 2 * CREDITS_AIR,
          height: credits.height + 2 * CREDITS_AIR,
        }
      : null
  }

  /** Makes the bubbles, the tags and the signs match what the map is showing now. */
  private draw() {
    // gliding: the prices and bubbles are off the map, and are worked out again once it stops (`unstow`)
    if (this.stowed) return
    this.drawnAt = performance.now()
    this.updateBand()
    this.drawQuietPrices()
    this.drawAreaPrices()
    this.declutter()
    // the price that was lit up, or under the mouse, may just have left the map
    this.light()
    this.dropStalePointer()
  }

  private updateBand() {
    // While the map moves, and after the person moved it themselves, what it showed before counts (no flicker at
    // the edge). Once the app has put the camera somewhere, or the window changed size after that, what it shows is
    // decided by where it is now: the same view always looks the same, whatever it showed before (the map loading
    // before or after a tap, say).
    const band = bandAt(this.map.getZoom(), this.pricedInView(), this.moving || this.movedByHand ? this.band : null)
    if (band === this.band) return
    this.band = band
    this.box.dataset.band = band
    // in the area band the bubbles carry the place names, so the map's own copies go see-through (they stay placed)
    for (const { id, opacity } of this.labelLayers) {
      this.map.setPaintProperty(id, 'text-opacity', band === 'area' ? 0 : opacity)
    }
  }

  /** How many stations selling the fuel are on screen. */
  private pricedInView() {
    const { fuel } = this
    const inView = this.inView()
    let count = 0
    for (const s of this.stations) if (s.prices[fuel] != null && inView(s)) count++
    return count
  }

  /** Says whether a point is in what the map shows, `margin` px past its edges included. */
  private inView(margin = 0) {
    const { width, height } = this.size
    const northWest = this.map.unproject([-margin, -margin])
    const southEast = this.map.unproject([width + margin, height + margin])
    return (p: Point) =>
      p.lon >= northWest.lng && p.lon <= southEast.lng && p.lat <= northWest.lat && p.lat >= southEast.lat
  }

  /**
   * A dot for every station selling the fuel, where the station is: under a light tag, under a solid sign (which
   * is lifted clear of it, `settleSigns`) or alone.
   */
  private drawDots() {
    const { fuel } = this
    this.dotted = dotOrder(
      this.stations.filter((s) => s.prices[fuel] != null),
      this.signed,
      (s) => s.prices[fuel]!,
    )
    // other dots: what was left out of the last ones no longer counts
    this.dotFades.clear()
    this.map.removeFeatureState({ source: 'stations' })
    this.map.getSource<maplibregl.GeoJSONSource>('stations')!.setData({
      type: 'FeatureCollection',
      features: this.dotted.map((s) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: lngLat(s) },
        properties: { id: s.id },
      })),
    })
  }

  /**
   * Leaves out the small dots that would not be drawn whole and alone: one that reaches under a sign, a bubble or
   * a bigger dot (`covers`), or that would touch the dot of a station that comes before it (one with a card, or
   * a cheaper one). Two stations side by side are one dot until the map is close enough to tell them apart, not a
   * dark smudge.
   */
  private sortOutDots(covers: Box[]) {
    const inView = this.inView(DOT_MARGIN)
    const near = this.dotted.filter(inView)
    const radius = dotRadiusAt(this.map.getZoom()) + DOT_OUTLINE / 2
    const drawn = clearDots(
      near.map((s) => this.map.project(lngLat(s))),
      radius,
      covers,
    )
    const leftOut = new Set(near.filter((_s, i) => !drawn[i]).map((s) => s.id))
    for (const id of leftOut) this.fadeDot(id, 0)
    for (const [id, { to }] of this.dotFades) if (to === 0 && !leftOut.has(id)) this.fadeDot(id, 1)
  }

  /** Sends a small dot towards drawn (1) or left out (0). */
  private fadeDot(id: string, to: number) {
    const fade = this.dotFades.get(id) ?? { now: 1, to: 1 }
    if (fade.to === to) return
    fade.to = to
    this.dotFades.set(id, fade)
    if (this.fadingSince == null) {
      this.fadingSince = performance.now()
      requestAnimationFrame(this.stepDotFades)
    }
  }

  private readonly stepDotFades = (time: number) => {
    const step = reducedMotion() ? 1 : Math.max(0, time - this.fadingSince!) / DOT_FADE_MS
    this.fadingSince = time
    let moving = false
    for (const [id, fade] of this.dotFades) {
      if (fade.now === fade.to) continue
      fade.now = fade.to > fade.now ? Math.min(fade.to, fade.now + step) : Math.max(fade.to, fade.now - step)
      this.map.setFeatureState({ source: 'stations', id }, { drawn: fade.now })
      if (fade.now === 1) this.dotFades.delete(id)
      else if (fade.now !== fade.to) moving = true
    }
    if (moving) requestAnimationFrame(this.stepDotFades)
    else this.fadingSince = null
  }

  /** Near: a light price tag on the stations in view (and just past its edges) that have no solid sign, the cheapest first. */
  private drawQuietPrices() {
    const { fuel } = this
    const wanted = new Map<string, { station: Station; price: number }>()
    if (this.band === 'near') {
      const inView = this.inView(QUIET_MARGIN)
      const signed = new Set(this.signed)
      this.stations
        .filter((s) => s.prices[fuel] != null && !signed.has(s.id) && inView(s))
        .sort((a, b) => a.prices[fuel]! - b.prices[fuel]!)
        .slice(0, MAX_QUIET_TAGS)
        .forEach((station) => wanted.set(station.id, { station, price: station.prices[fuel]! }))
    }
    sync(this.quietTags, wanted, ({ station, price }) =>
      this.pin(
        this.pointable(
          priceSign(station, price, true, () => this.onPick(station.id)),
          station.id,
        ),
        station,
        'bottom',
        QUIET_LIFT,
      ),
    )
  }

  /**
   * Area: the lowest price of each town around what the map shows, for the places busy enough at this zoom
   * (`minWeightAt`). A name is written once (`oneOfEachName`), and where two bubbles would be closer than
   * `BUBBLES_APART`, the clearly bigger place stays (`outranks`); otherwise one at least 5 ¢ cheaper, otherwise the
   * bigger, or the cheaper of two alike (`winsOver`). The one that loses, or that a sign would cover, slides aside when a small move clears
   * it (`claimEach`). A bubble that is still wanted is not touched; one whose town now has another lowest price
   * (another zoom step groups it differently) only gets the new price written on it.
   */
  private drawAreaPrices() {
    let wanted = new Map<string, AreaPrice>()
    if (this.band === 'area') {
      const step = stepOf(this.map.getZoom())
      // a little past the edges, so that bubbles are there before the map brings them in
      const inView = this.inView(AREA_MARGIN)
      const around = this.areasAt(step).filter((area) => area.weight >= minWeightAt(step) && inView(area))
      // a bubble that a sign or a bubble that wins over it will cover, even once moved aside, is not put on the
      // map: fewer things to move with it, and the next one down gets the room
      const { taken } = this.settleSigns()
      const room = (area: AreaPrice) => {
        const { x, y } = this.map.project(lngLat(area))
        return sureBubbleBox(x, y, area.name, this.nameWidth)
      }
      const clear = claimEach(
        oneOfEachName(around).sort(weightiestFirst),
        room,
        taken,
        winsOver,
        outranks,
        BUBBLE_ASIDE,
        BUBBLES_APART,
      )
      wanted = new Map(clear.slice(0, MAX_AREA_BUBBLES).map(({ item }) => [item.key, item]))
    }
    this.shownAreas = wanted
    sync(
      this.areaBubbles,
      wanted,
      ({ key, name, price, lat, lon }) => {
        const zoomIn = () => {
          const area = this.shownAreas.get(key)
          if (area) this.stepInto(area)
        }
        return this.pin(areaBubble('town', name, name, price, zoomIn), { lat, lon }, 'center')
      },
      (el, area) => repriceBubble(el, area.name, area.price),
    )
  }

  /** How wide a bubble's name is, in px, in the font the styles give it (styles/map.css). */
  private readonly nameWidths = new Map<string, number>()
  private readonly pen = document.createElement('canvas').getContext('2d')
  private readonly nameWidth = (text: string) => {
    const known = this.nameWidths.get(text)
    if (known != null || !this.pen) return known ?? text.length * 6.4
    this.pen.font = `600 12px ${getComputedStyle(this.box).fontFamily}`
    const { width } = this.pen.measureText(text)
    // kept only once our own font is there: before that, another one is measured
    if (document.fonts.status === 'loaded') this.nameWidths.set(text, width)
    return width
  }

  /**
   * Works out the town bubbles of every zoom step that shows them, a step at a time while the page has nothing else
   * to do, the steps nearest the map's zoom first. Worked out only when the map got there, they took the frames of
   * the first glide in: it stuttered, or seemed to jump.
   */
  private workOutAreas() {
    const turn = ++this.areasTurn
    const steps: number[] = []
    for (let step = stepOf(REGIONS_BELOW_ZOOM); step < EVERY_PRICE_FROM_ZOOM; step += 0.5) steps.push(step)
    const next = () => {
      // other prices or another fuel since (their own turn has started), or the map is gone
      if (turn !== this.areasTurn) return
      const zoom = this.map.getZoom()
      const step = steps
        .filter((one) => !this.areas.has(one))
        .sort((a, b) => Math.abs(a - zoom) - Math.abs(b - zoom))[0]
      if (step == null) return
      this.areasAt(step)
      whenIdle(next)
    }
    whenIdle(next)
  }

  /** The town bubbles of a zoom step. */
  private areasAt(step: number) {
    let areas = this.areas.get(step)
    if (!areas) {
      areas = townPrices(this.stations, this.fuel, reachKmAt(step, this.middle.lat), TOWN_PARTS)
      this.areas.set(step, areas)
    }
    return areas
  }

  /** Region: one bubble per administrative region. They are always there; the styles show them only from far away. */
  private drawRegionPrices() {
    this.shownRegions = new Map(regionPrices(this.stations, this.fuel).map((region) => [region.key, region]))
    sync(
      this.regionBubbles,
      this.shownRegions,
      ({ key, name, price, lat, lon }) => {
        const zoomIn = () => {
          const region = this.shownRegions.get(key)
          // close enough for the towns of the region to show
          if (region) this.stepInto(region, REGIONS_BELOW_ZOOM + 0.6)
        }
        const label = regionLabel(name, this.nameWidth)
        return this.pin(areaBubble('region', label, name, price, zoomIn), { lat, lon }, 'center')
      },
      (el, region) => repriceBubble(el, region.name, region.price),
    )
  }

  /**
   * Gives the solid signs their room (`placeSigns`: the best fill-up first, which nothing ever hides), and says
   * what they took (`signs`; `taken` is that and the button for the map's credits, which is drawn over bubbles and
   * tags) and which of them are left with a dot to place. Every sign is lifted clear of its station's small dot.
   */
  private settleSigns() {
    const { selectedId, bestId, referenceId } = this.marks
    const zoom = this.map.getZoom()
    // the sign's pointer ends on the outer edge of the dot, which grows as the map comes closer
    const lift = liftOver(dotRadiusAt(zoom) + DOT_OUTLINE)
    if (lift !== this.lift) {
      this.lift = lift
      this.box.style.setProperty('--dot-lift', `${lift}px`)
    }
    const tags = this.signed.filter((id) => this.signs.has(id)).map((id) => ({ id, tag: this.signs.get(id)! }))
    const at = tags.map(({ id, tag }) => {
      const { x, y } = this.map.project(tag.marker.getLngLat())
      return { x, y, best: id === bestId, selected: id === selectedId, reference: id === referenceId }
    })
    // over the whole province no sign is left; from further out than a town, where the person's stations are all
    // on one spot, only the ones that stand out
    const keep = this.band === 'region' ? 'none' : zoom < LOCAL_FROM_ZOOM ? 'standouts' : 'all'
    const { placed, taken } = placeSigns(at, lift, keep, this.covers())
    const dots: { tag: Tag; x: number; y: number; rank: number }[] = []
    tags.forEach(({ tag }, i) => {
      const { place, rank, gone } = placed[i]
      const whole = place != null
      if (place && (place.side !== 'above' || place.push)) {
        tag.el.dataset.side = place.side
        tag.el.style.setProperty('--push', `${place.push}px`)
      } else delete tag.el.dataset.side
      tag.el.classList.toggle('mini', !whole)
      // a whole sign is above every dot and every bubble, the most important one above the others
      tag.el.style.zIndex = whole ? String(6 - rank) : '1'
      if (whole) tag.el.classList.remove('gone')
      else if (gone) tag.el.classList.add('gone')
      else dots.push({ tag, ...at[i], rank })
    })
    // the most important first, like the signs
    dots.sort((a, b) => a.rank - b.rank)
    const signBoxes = [...taken]
    if (this.credits) taken.push(this.credits)
    return { taken, signs: signBoxes, dots }
  }

  /**
   * What lies over the map, for the selected sign and the reference's to keep clear of when they can (`placeSigns`):
   * the cards and the list at the bottom, the column on a computer, and what is past the edges of the screen. The
   * controls at the top are not counted: the camera keeps room under them for a sign (ROOM).
   */
  private covers(): Box[] {
    const { width, height } = this.size
    const { bottom, left } = this.cover
    const FAR = 4000
    return [
      { x: -FAR, y: -FAR, width: width + 2 * FAR, height: FAR },
      { x: -FAR, y: height - bottom, width: width + 2 * FAR, height: bottom + FAR },
      { x: -FAR, y: -FAR, width: FAR + left, height: height + 2 * FAR },
      { x: width, y: -FAR, width: FAR, height: height + 2 * FAR },
    ]
  }

  /**
   * Whatever would sit on top of something more important steps back: a sign shrinks to a dot ("mini"), a tag or
   * a bubble hides. The best fill-up's sign is the most important thing on the map: it never steps back (over the
   * whole province no sign is shown, that one included). A dot is
   * drawn whole and alone, or not at all: one that would reach under a sign or a bubble, or touch another dot (the
   * person's own included), is taken off the map ("gone" for a sign's dot, faded away for a small one). The sign
   * beside it stands for both stations: several on one spot are one sign and a dot or two, not a black heap.
   * Bubbles and tags also keep clear of the button for the map's credits, drawn over them.
   */
  private declutter() {
    if (this.stowed) return
    const taken: Box[] = []
    const settle = (tags: Iterable<Tag>, boxAt: (tag: Tag, x: number, y: number) => Box) => {
      for (const tag of tags) {
        const { x, y } = this.map.project(tag.marker.getLngLat())
        tag.el.classList.toggle('mini', !claim(taken, boxAt(tag, x, y)))
      }
    }
    const bubble = (tag: Tag, x: number, y: number) => {
      // measured once it is laid out
      if (!tag.size?.width) tag.size = { width: tag.el.offsetWidth, height: tag.el.offsetHeight }
      return bubbleBox(x, y, tag.size)
    }
    const byPrice = (tags: Map<string, Tag>) => [...tags.values()].sort(cheapestFirst)

    if (this.band === 'region') {
      // no sign this far out (`settleSigns` takes them off); a bubble still moves aside for one, were there any
      const { taken: signAndCredits, signs } = this.settleSigns()
      taken.push(...signAndCredits)
      // the regions closest to the person keep their bubble
      const from = this.start ?? this.middle
      const far = ({ marker }: Tag) => {
        const { lng, lat } = marker.getLngLat()
        return (lng - from.lon) ** 2 + ((lat - from.lat) * 1.4) ** 2
      }
      for (const tag of [...this.regionBubbles.values()].sort((a, b) => far(a) - far(b))) {
        const { x, y } = this.map.project(tag.marker.getLngLat())
        const own = bubble(tag, x, y)
        const aside = asideFrom(signs, own, BUBBLE_ASIDE)
        const room = aside && claim(taken, { ...own, x: own.x + aside.dx, y: own.y + aside.dy })
        tag.el.classList.toggle('mini', !room)
        // one with no room keeps the place it had while it goes
        if (aside && room) tag.el.style.translate = aside.dx || aside.dy ? `${aside.dx}px ${aside.dy}px` : ''
      }
      this.sortOutDots(taken)
      return
    }

    const { taken: signsAndCredits, dots } = this.settleSigns()
    taken.push(...signsAndCredits)
    // then the town bubbles, by the same rule as when they were chosen: they give way to the signs, and one that
    // loses, or that a sign would cover, slides aside when a small move clears it (the styles move it there)
    const areaOf = (tag: Tag) => this.shownAreas.get(tag.key)!
    const towns = [...this.areaBubbles.values()].sort((a, b) => weightiestFirst(areaOf(a), areaOf(b)))
    const roomOf = (tag: Tag) => {
      const { x, y } = this.map.project(tag.marker.getLngLat())
      return bubble(tag, x, y)
    }
    const placed = new Map(
      claimEach(
        towns,
        roomOf,
        taken,
        (a, b) => winsOver(areaOf(a), areaOf(b)),
        (a, b) => outranks(areaOf(a), areaOf(b)),
        BUBBLE_ASIDE,
        BUBBLES_APART,
      ).map(({ item, dx, dy }) => [item, { dx, dy }]),
    )
    for (const tag of towns) {
      const aside = placed.get(tag)
      tag.el.classList.toggle('mini', !aside)
      // one with no room keeps the place it had while it goes
      if (aside) tag.el.style.translate = aside.dx || aside.dy ? `${aside.dx}px ${aside.dy}px` : ''
    }
    // then the dots, each drawn whole or not at all: the person's own first, then those of the signs that had no
    // room, clear of every sign and bubble and of each other, then the small ones of every station (a whole sign
    // stands clear of its own)
    const dotted: Box[] = []
    if (this.position) {
      const { x, y } = this.map.project(lngLat(this.position))
      dotted.push(positionBox(x, y))
    }
    for (const { tag, x, y } of dots) {
      tag.el.classList.toggle('gone', !(free(taken, dotBody(x, y)) && claim(dotted, dotBox(x, y))))
    }
    this.sortOutDots([...taken, ...dotted])
    // and the light tags, the cheapest first, around all of that
    taken.push(...dotted)
    settle(byPrice(this.quietTags), (_tag, x, y) => quietBox(x, y))
  }
}
