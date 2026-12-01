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

/** Money with its sign, for savings: +1,53 or −0,40. A rounded zero has no sign. */
export function signedMoney(dollars: number) {
  const rounded = Math.round(dollars * 100) / 100
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${fmtMoney(Math.abs(rounded))}`
}

/** Under half a cent an amount is written 0,00: neither a gain nor a loss. */
export const isNothing = (dollars: number) => Math.abs(dollars) < 0.005

export const FUEL_LABEL: Record<Fuel, string> = { R: 'Régulier', S: 'Super', D: 'Diesel' }
