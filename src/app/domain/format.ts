// How numbers are written on screen, in French: prices like station signs, money, distances.
import type { DetourCounted } from './ranking'
import type { Fuel } from './station'

const decimals = (n: number) => new Intl.NumberFormat('fr-CA', { minimumFractionDigits: n, maximumFractionDigits: n })
const one = decimals(1)
const two = decimals(2)
const none = decimals(0)

/** A posted price the way the sign shows it: 171,9 */
export const fmtPrice = (cents: number) => one.format(cents)
export const fmtMoney = (dollars: number) => two.format(dollars)
export const fmtKm = (km: number) => (km < 10 ? one : none).format(km)

/**
 * The driving behind a detour amount: "2,4", or "≈ 2,4" when an estimated distance is involved. "0,0 km" would sit
 * oddly next to cents it costs, so that is "moins de 0,1", which is exact as it stands and takes no "≈".
 */
export function fmtDetourKm(km: number, detourCents: number, estimated: boolean) {
  const written = fmtKm(km)
  if (written === fmtKm(0) && detourCents !== 0) return 'moins de 0,1'
  return estimated ? `≈ ${written}` : written
}

/** A distance as shown beside a station: "4,2 km", or "≈ 4,2 km" when it is an estimate. */
export const fmtDistance = (km: number, estimated: boolean) => `${estimated ? '≈ ' : ''}${fmtKm(km)} km`

/**
 * The second line of a card's details: the driving more than to the reference, there and back or one way as the
 * person counts it, or the driving it saves. "Moins de route" when the station is closer; a station a few metres
 * closer whose driving saves no cent reads as no detour at all ("Détour, 0,0 km de plus"), not as "0,0 km de
 * moins". With road distances the cents follow the fuel each road burns, so a station farther by the highway can
 * cost less than the town route to the reference: its line is a detour with a minus.
 */
export function detourWords(extraKm: number, detourCents: number, estimated: boolean, counted: DetourCounted) {
  const tiny = fmtKm(Math.abs(extraKm)) === fmtKm(0)
  const closer = extraKm < 0 && !(tiny && detourCents === 0)
  const km = closer ? -extraKm : Math.max(0, extraKm)
  return {
    label: closer ? 'Moins de route' : 'Détour',
    distance: `${fmtDetourKm(km, detourCents, estimated)} km de ${closer ? 'moins' : 'plus'}`,
    // written after the distance, and made to stand out: the amount depends on it
    way: counted === 'oneWay' ? 'aller simple' : 'aller-retour',
  }
}

/** Whole cents as money with its sign, for savings: +1,53 or −0,40. Zero has no sign. */
export function signedCents(cents: number) {
  return `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${fmtMoney(Math.abs(cents) / 100)}`
}

export const FUEL_LABEL: Record<Fuel, string> = { R: 'Régulier', S: 'Super', D: 'Diesel' }

/** What a stale price's mark says in words: "Prix inchangé depuis 4 jours". */
export const stalePriceWords = (days: number) => `Prix inchangé depuis ${days} jours`
