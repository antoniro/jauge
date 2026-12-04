// What the phone's list and the list of a wide screen's column agree on about their rows.
import { fmtPrice, signedCents } from '../domain/format'
import type { Ranked } from '../domain/ranking'
import { stationName } from '../domain/station'

/** Rows that get rolling digits and slide to their new rank; the rest update at once. */
export const LIVE_ROWS = 12

/** What a ranked row is called, for whoever does not see it. */
export const rankedRowName = (ranked: Ranked, rank: number) =>
  `${rank}. ${stationName(ranked.station)}, ${fmtPrice(ranked.price)} cents le litre, différence réelle ${signedCents(-ranked.realCents)} $`
