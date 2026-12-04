// Road distances from the starting point, measured by the worker (src/app/roads/worker.ts) as the starting point
// changes. Until they arrive, and for any station they could not reach, the ranking uses its estimates.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RoadDistance, RoadDistances } from '../domain/ranking'
import { straightKm } from '../domain/ranking'
import type { Point, Station } from '../domain/station'
import type { MeasureAnswer, MeasureAsk } from '../roads/messages'
import { RETRY_MS } from '../roads/messages'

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

/** What a question asked: from where, how far, which stations. */
interface Asked {
  from: string
  km: number
  ids: ReadonlySet<string>
}

interface Answered {
  roads: RoadDistances | null
  /** what it answers; null once it is worth asking again */
  asked: Asked | null
  unavailable: boolean
  /** the tiles could not all be had: asked again after RETRY_MS */
  retry: boolean
}

const keyOf = (p: Point) => `${p.lat},${p.lon}`

/**
 * Asks for the road distance of every station within `radiusKm` of `from` (a straight line: no station is closer by
 * road than in a straight line). Asks again when the starting point moves, the radius grows, stations appear, or a
 * minute after the tiles could not be had.
 */
export function useRoadDistances(from: Point | null, stations: Station[], radiusKm: number): Roads {
  const worker = useRef<Worker | null>(null)
  const asked = useRef(new Map<number, Asked>())
  const lastId = useRef(0)
  const [answered, setAnswered] = useState<Answered>({ roads: null, asked: null, unavailable: false, retry: false })
  const km = Math.min(MOST_KM, radiusKm)
  const near = useMemo(() => (from ? stations.filter((s) => straightKm(from, s) <= km) : []), [from, stations, km])
  const fromKey = from && keyOf(from)
  // a wider answer from the same point covers a narrower question, and new prices for the same stations need none
  const done = answered.asked
  const covered = done != null && done.from === fromKey && done.km >= km && near.every((s) => done.ids.has(s.id))
  // an answer for a starting point left behind is of no use: the ranking only uses distances from its own
  const current = useRef(fromKey)
  useEffect(() => {
    current.current = fromKey
  }, [fromKey])

  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )

  useEffect(() => {
    if (!answered.retry) return
    const timer = setTimeout(() => setAnswered((now) => (now === answered ? { ...now, asked: null } : now)), RETRY_MS)
    return () => clearTimeout(timer)
  }, [answered])

  useEffect(() => {
    // asked even before the stations are in: the tiles load meanwhile
    if (!from || covered) return
    if (!worker.current) {
      worker.current = new Worker(new URL('../roads/worker.ts', import.meta.url), { type: 'module' })
      worker.current.onmessage = ({ data }: MessageEvent<MeasureAnswer>) => {
        const question = asked.current.get(data.id)
        // questions asked before it were skipped by the worker: only the latest is answered
        for (const id of asked.current.keys()) if (id <= data.id) asked.current.delete(id)
        if (!question || question.from !== current.current) return
        const byId =
          data.distances &&
          new Map<string, RoadDistance>(data.distances.map(([id, km, highwayKm]) => [id, { km, highwayKm }]))
        setAnswered({
          roads: byId && { from: data.from, byId },
          asked: question,
          unavailable: byId == null,
          retry: data.retry,
        })
      }
    }
    const id = ++lastId.current
    asked.current.set(id, { from: keyOf(from), km, ids: new Set(near.map((s) => s.id)) })
    const ask: MeasureAsk = {
      id,
      base: import.meta.env.BASE_URL,
      from: { lat: from.lat, lon: from.lon },
      radiusKm: km,
      stations: near.map(({ id, lat, lon }) => ({ id, lat, lon })),
    }
    worker.current.postMessage(ask)
  }, [from, near, km, covered])

  return { roads: answered.roads, measuring: from != null && !covered, unavailable: covered && answered.unavailable }
}
