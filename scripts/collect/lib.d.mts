// What the app uses of lib.mjs, described for TypeScript.
type Fuel = 'R' | 'S' | 'D'

/** A station as the collector saves it (docs/data.md): short keys, because the file holds some 2,500 of them. */
export interface SavedStation {
  id: string
  n: string
  b: string | null
  a: string
  r: string
  lat: number
  lon: number
  p: Partial<Record<Fuel, number>>
  /** per fuel, when its price last changed, in seconds */
  t?: Partial<Record<Fuel, number>>
}

export const FEED: string
export function toStations(feed: unknown): Promise<{ generatedAt: string | null; stations: SavedStation[] }>
export function stamp(iso: string): string
export function diff(
  previous: SavedStation[] | undefined,
  stations: SavedStation[],
  at: string,
): { stations: SavedStation[] }
export function looksBroken(previousCount: number, count: number): boolean
