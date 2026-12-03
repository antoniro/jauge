// The map, for React: it hands what the screen wants shown to PriceMap, which drives MapLibre.
import { useEffect, useRef } from 'react'
import type { Bounds, Place } from '../../domain/places'
import type { Fuel, Point, Station } from '../../domain/station'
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
  /** the person's own position: the "you are here" dot */
  position: Point | null
  /** goes up each time the person asks for their position, or to see it again: the map shows them again */
  recentred: number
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
  const { dark, stations, fuel, signs, bestId, referenceId, selected, position, recentred, start, bounds } = props
  const { coverTop, coverBottom, coverLeft, onPick, onAway, onCentred } = props
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<PriceMap>(null)
  const seen = useRef({ position, recentred, stations })

  useEffect(() => {
    const created = new PriceMap(box.current!, dark)
    map.current = created
    return () => created.destroy()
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
    // The map moves only when the person asks: selecting a station, choosing a place or "Ma position". When they
    // drove on, or new prices arrived (another station may come in front), the dot, the line and the signs follow,
    // but the map stays where they put it.
    const before = seen.current
    seen.current = { position, recentred, stations }
    const drove = before.position != null && position != null && position !== before.position
    const refreshed = before.stations.length > 0 && stations !== before.stations
    const camera = recentred !== before.recentred ? 'again' : drove || refreshed ? 'stay' : 'frame'
    map.current!.lookAt({ start, selected, bounds, cover }, camera)
  }, [start, selected, bounds, coverTop, coverBottom, coverLeft, position, recentred, stations])

  return <div ref={box} className="station-map" />
}
