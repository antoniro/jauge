// How numbers are written on screen, in French: prices like station signs, money, distances.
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
 * The driving behind a detour amount, roughly: "≈ 2,4". "≈ 0,0 km" would sit oddly next to cents it costs, so that
 * is "moins de 0,1", which is exact as it stands and takes no "≈".
 */
export function fmtDetourKm(km: number, detourCents: number) {
  const written = fmtKm(km)
  return written === fmtKm(0) && detourCents !== 0 ? 'moins de 0,1' : `≈ ${written}`
}

/**
 * The second line of a card's details: the driving more than to the reference, there and back, or the driving it
 * saves. It is "Moins de route" only when that saves money: a station a few metres closer that saves no cent of
 * driving reads as no detour at all ("Détour, ≈ 0,0 km de plus"), not as "0,0 km de moins".
 */
export function detourWords(extraKm: number, detourCents: number) {
  const closer = detourCents < 0
  const km = closer ? -extraKm : Math.max(0, extraKm)
  return {
    label: closer ? 'Moins de route' : 'Détour',
    distance: `${fmtDetourKm(km, detourCents)} km de ${closer ? 'moins' : 'plus'}, aller-retour`,
  }
}

/** Whole cents as money with its sign, for savings: +1,53 or −0,40. Zero has no sign. */
export function signedCents(cents: number) {
  return `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${fmtMoney(Math.abs(cents) / 100)}`
}

export const FUEL_LABEL: Record<Fuel, string> = { R: 'Régulier', S: 'Super', D: 'Diesel' }
