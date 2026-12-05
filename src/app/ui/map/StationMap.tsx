// The map, for React: it hands what the screen wants shown to PriceMap, which drives MapLibre.
import { useEffect, useRef } from 'react'
import type { Bounds, Place } from '../../domain/places'
import type { Fuel, Point, Station } from '../../domain/station'
import { pointed, spot } from '../../state/pointed'
import type { MapRequest } from '../../state/useScreen'
import { PriceMap } from './PriceMap'

interface Props {
  dark: boolean
  stations: Station[]
  fuel: Fuel
  /** the stations that get a solid sign, most important first */
  signs: Station[]
  bestId?: string
  referenceId?: string
  selected: Station | null
  /** the station the selected one's card is compared with ("vs" on it), framed with it */
  compared: Station | null
  /** the person's own position: the "you are here" dot */
  position: Point | null
  /** what the person last asked of the map: it moves on a new request, and at no other time (useScreen) */
  asked: MapRequest
  /** the starting point: the dotted line to the selected station starts here */
  start: Point | null
  /** what to show when no station is selected */
  bounds: Bounds | null
  /** how much of the map the controls, the cards and the list cover on each side, in px */
  coverTop: number
  coverBottom: number
  coverLeft: number
  onPick: (id: string) => void
  onAway: (place: Place | null) => void
  /** the map shows the person where it last put them, or no longer does */
  onCentred: (centred: boolean) => void
}

export default function StationMap(props: Props) {
  // another theme is another base map: start again
  return <ThemedMap key={props.dark ? 'dark' : 'light'} {...props} />
}

function ThemedMap(props: Props) {
  const { dark, stations, fuel, signs, bestId, referenceId, selected, compared, position, asked, start, bounds } = props
  const { coverTop, coverBottom, coverLeft, onPick, onAway, onCentred } = props
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<PriceMap>(null)
  /** the last request the map answered; none yet, so that it frames what it is first given */
  const answered = useRef<number | null>(null)

  useEffect(() => {
    const created = new PriceMap(box.current!, dark)
    map.current = created
    // the station pointed at lights up on the map, and the map says which price the mouse is on, and where
    created.onPointed = (id) => pointed.set(id ? { id, from: 'map' } : null)
    created.onSpot = spot.set
    const unhear = pointed.subscribe(() => created.pointAt(pointed.get()))
    return () => {
      unhear()
      pointed.set(null)
      spot.set(null)
      created.destroy()
    }
  }, [dark])
  useEffect(() => {
    map.current!.onPick = onPick
    map.current!.onAway = onAway
    map.current!.onCentred = onCentred
  }, [onPick, onAway, onCentred])
  useEffect(() => {
    map.current!.show(stations, fuel, signs, { bestId, referenceId, selectedId: selected?.id })
  }, [stations, fuel, signs, bestId, referenceId, selected])
  useEffect(() => map.current!.showPosition(position), [position])
  useEffect(() => {
    const cover = { top: coverTop, bottom: coverBottom, left: coverLeft }
    // The map moves only when the person asks it to (a new request). Whatever else changes what is in front
    // (they drove on, new prices, the litres, the fuel, a setting), the dot, the line and the signs follow, and the
    // map stays where they put it.
    const camera = asked.count !== answered.current ? asked.how : 'stay'
    answered.current = asked.count
    map.current!.lookAt({ start, selected, compared, bounds, cover }, camera)
  }, [start, selected, compared, bounds, coverTop, coverBottom, coverLeft, asked])

  return <div ref={box} className="station-map" />
}
