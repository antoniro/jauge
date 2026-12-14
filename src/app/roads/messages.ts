// What the screen asks the road distance worker (worker.ts), and what it answers.

export interface MeasureAsk {
  /** tells one question from the next */
  id: number
  /** where the site is served from ("/" on jauge.ca): the tiles are under roads/ there */
  base: string
  /** the starting point */
  from: { lat: number; lon: number }
  /** how far around it stations are asked for, in km (the tiles reach a little farther) */
  radiusKm: number
  stations: { id: string; lat: number; lon: number }[]
}

export interface MeasureAnswer {
  id: number
  from: { lat: number; lon: number }
  /**
   * [station id, km by road, of which highway km] for every station a route was found to; the others keep their
   * estimate. null when the site says there are no road tiles to measure on (none published, or none this page can
   * read); empty, with `retry`, while they cannot be had for now (no network, the site failing, a tile missing).
   */
  distances: [string, number, number][] | null
  /** the tiles, or some of them, could not be had: none of the distances are given, and the question is worth asking again after RETRY_MS */
  retry: boolean
}

/** After the road tiles could not be had, they are not asked for again before this, in ms. */
export const RETRY_MS = 60_000

export interface TripAsk extends Pick<MeasureAsk, 'base' | 'from' | 'stations'> {
  end: { lat: number; lon: number }
}

export interface Leg {
  km: number
  highwayKm: number
  minutes: number
}

export interface Trip {
  direct: Leg
  stops: { id: string; to: Leg; onward: Leg; path?: [number, number][] }[]
  /** Road junctions in order, longitude first. */
  path: [number, number][]
}

export type TripAnswer = Trip | 'trip-too-long' | null
