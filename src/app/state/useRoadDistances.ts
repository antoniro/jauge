// Road distances from the starting point, measured by the worker (src/app/roads/worker.ts) as the starting point
// changes. Until they arrive, and for any station they could not reach, the ranking uses its estimates.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RoadDistance, RoadDistances } from '../domain/ranking'
import { straightKm } from '../domain/ranking'
import type { Point, Station } from '../domain/station'
import type { MeasureAnswer, MeasureAsk } from '../roads/messages'

/** The widest area worth measuring, in km: past it stations are estimated (the far north, where the closest is far). */
const MOST_KM = 100

export interface Roads {
  /** the last distances measured, from wherever they were measured */
  roads: RoadDistances | null
  /** the distances for `from`, as it is asked now, are still to come */
  measuring: boolean
  /** there are no road tiles to measure on: estimates are all there will be, so nothing should wait for them */
  unavailable: boolean
}

interface Answered {
  roads: RoadDistances | null
  /** what was asked: from where, how far, for how many stations */
  key: string
  unavailable: boolean
}

const askKey = (from: Point, km: number, count: number) => `${from.lat},${from.lon}|${km}|${count}`

/**
 * Asks for the road distance of every station within `radiusKm` of `from` (a straight line: no station is closer by
 * road than in a straight line). Asks again when the starting point moves, the radius grows, or stations appear.
 */
export function useRoadDistances(from: Point | null, stations: Station[], radiusKm: number): Roads {
  const worker = useRef<Worker | null>(null)
  const asked = useRef(new Map<number, string>())
  const lastId = useRef(0)
  const [answered, setAnswered] = useState<Answered>({ roads: null, key: '', unavailable: false })
  const km = Math.min(MOST_KM, radiusKm)
  const near = useMemo(() => (from ? stations.filter((s) => straightKm(from, s) <= km) : []), [from, stations, km])
  // a wider answer from the same point covers a narrower question, and new prices for the same stations need none
  const wanted = from ? askKey(from, km, near.length) : ''
  const [answeredFrom, answeredKm, answeredCount] = answered.key.split('|')
  const covered =
    from != null &&
    answeredFrom === `${from.lat},${from.lon}` &&
    Number(answeredKm) >= km &&
    Number(answeredCount) >= near.length

  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )

  useEffect(() => {
    // asked even before the stations are in: the tiles load meanwhile
    if (!from || covered) return
    if (!worker.current) {
      worker.current = new Worker(new URL('../roads/worker.ts', import.meta.url), { type: 'module' })
      worker.current.onmessage = ({ data }: MessageEvent<MeasureAnswer>) => {
        const key = asked.current.get(data.id) ?? ''
        // questions asked before it were skipped by the worker: only the latest is answered
        for (const id of asked.current.keys()) if (id <= data.id) asked.current.delete(id)
        // how long it took, for measuring on a slow phone (the browser's performance timeline)
        if (data.timing) performance.mark('road-distances', { detail: data.timing })
        // an answer for a starting point left behind is still kept: the ranking only uses distances from its own
        if (data.distances == null) return setAnswered({ roads: null, key, unavailable: true })
        const byId = new Map<string, RoadDistance>(data.distances.map(([id, km, highwayKm]) => [id, { km, highwayKm }]))
        setAnswered({ roads: { from: data.from, byId }, key, unavailable: false })
      }
    }
    const id = ++lastId.current
    asked.current.set(id, wanted)
    const ask: MeasureAsk = {
      id,
      base: import.meta.env.BASE_URL,
      from: { lat: from.lat, lon: from.lon },
      radiusKm: km,
      stations: near.map(({ id, lat, lon }) => ({ id, lat, lon })),
    }
    worker.current.postMessage(ask)
  }, [from, near, km, wanted, covered])

  return { roads: answered.roads, measuring: from != null && !covered, unavailable: answered.unavailable }
}
