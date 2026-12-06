// What the phone's list and the list of a wide screen's column agree on about their rows.
import { fmtPrice, stalePriceWords, signedCents } from '../domain/format'
import type { RankingShown } from '../domain/looking'
import type { Ranked } from '../domain/ranking'
import { stationName } from '../domain/station'

/** Rows that get rolling digits and slide to their new rank; the rest update at once. */
export const LIVE_ROWS = 12

/** What a ranked row is called, for whoever does not see it. A station listed without a rank has `null`. */
export const rankedRowName = (ranked: Ranked, rank: number | null, staleDays: number | null = null) =>
  `${rank == null ? '' : `${rank}. `}${stationName(ranked.station)}, ${fmtPrice(ranked.price)} cents le litre${staleWords(staleDays)}, différence réelle ${signedCents(-ranked.realCents)} $`

/** A stale price in a row's name, after its price: " (prix inchangé depuis 5 jours)"; nothing for a fresh one. */
export const staleWords = (days: number | null) => (days == null ? '' : ` (${stalePriceWords(days).toLowerCase()})`)

/**
 * The stations the list of a wide screen's column shows for a ranking: the ranked ones, then the selected station
 * when it is not one of them (`kept`: a price clicked on the map past the area compared, a reference just
 * released). It has a card, so it has a row: last, and without a rank.
 */
export const listedIn = (shown: RankingShown) => (shown.kept ? [...shown.list, shown.kept] : shown.list)
