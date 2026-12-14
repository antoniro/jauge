import type { Point, Station } from '../domain/station'
import type { Trip, TripAnswer, TripAsk } from './messages'
export type { Trip, Leg } from './messages'

/** A separate worker per trip lets cancellation stop the search and free its network immediately. */
export async function measureTrip(start: Point, end: Point, stations: Station[], signal: AbortSignal): Promise<Trip> {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  let abort: () => void
  return new Promise<Trip>((resolve, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort)
    worker.onerror = reject
    worker.onmessageerror = reject
    worker.onmessage = ({ data }: MessageEvent<TripAnswer>) =>
      data && typeof data !== 'string' ? resolve(data) : reject(new Error(data ?? 'No road route available'))
    worker.postMessage({
      base: import.meta.env.BASE_URL,
      from: start,
      end,
      stations: stations.map(({ id, lat, lon }) => ({ id, lat, lon })),
    } satisfies TripAsk)
  }).finally(() => {
    signal.removeEventListener('abort', abort)
    worker.terminate()
  })
}
