// What the screen asks the road distance worker (worker.ts), and what it answers.

export interface MeasureAsk {
  /** tells one question from the next */
  id: number
  /** where the site is served from ("/jauge/"): the tiles are under roads/ there */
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
  radiusKm: number
  /**
   * [station id, km by road, of which highway km] for every station a route was found to; the others keep their
   * estimate. null when there are no road tiles to measure on (none published, or the site cannot be reached).
   */
  distances: [string, number, number][] | null
  /** how long each step took, for measuring the app on a slow phone */
  timing?: {
    loadMs: number
    assembleMs: number
    measureMs: number
    tiles: number
    junctions: number
    downloadedKb: number
  }
}
