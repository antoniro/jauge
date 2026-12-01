// A station's price history: one change per line, as saved by the collector (formats: docs/data.md).
import type { Fuel } from './station'

/** A price change: from `at` (milliseconds) on, the posted price is `price`. `null` means the station stopped selling the fuel. */
export interface Change {
  at: number
  price: number | null
}

/** Reads one monthly history file and keeps the lines of one fuel, oldest first. Lines that make no sense are dropped. */
export function parseHistory(csv: string, fuel: Fuel): Change[] {
  const changes: Change[] = []
  for (const line of csv.split('\n')) {
    const [when, lineFuel, amount] = line.trim().split(',')
    if (lineFuel !== fuel) continue
    const at = Date.parse(when)
    if (Number.isNaN(at)) continue
    const price = amount ? Number(amount) : null
    if (price != null && !(price > 0)) continue
    changes.push({ at, price })
  }
  return changes.sort((a, b) => a.at - b.at)
}

/** The monthly files that cover a period, oldest first: ["2026-10", "2026-11"]. */
export function monthsBetween(from: number, to: number): string[] {
  const out: string[] = []
  const d = new Date(from)
  d.setUTCDate(1)
  d.setUTCHours(0, 0, 0, 0)
  while (d.getTime() <= to) {
    out.push(d.toISOString().slice(0, 7))
    d.setUTCMonth(d.getUTCMonth() + 1)
  }
  return out
}

/** The price in force at a moment, or null if we know nothing that early (or the fuel was not sold). */
export function priceAt(changes: Change[], moment: number): number | null {
  let price: number | null = null
  for (const change of changes) {
    if (change.at > moment) break
    price = change.price
  }
  return price
}

/** A price in force from `at` on. */
export interface Step {
  at: number
  price: number
}

/**
 * The line a chart draws for the period [from, to]: where it starts, then each price change after that.
 * It starts at `from` when a price was already in force then, and later when the history is younger than the period.
 * Empty when nothing is known. (A fuel that stopped being sold for a while keeps its last price on the line.)
 */
export function priceLine(changes: Change[], from: number, to: number): Step[] {
  const sold = changes.filter((change): change is Step => change.price != null)
  const before = priceAt(sold, from)
  const inside = sold.filter((change) => change.at > from && change.at <= to)
  return before == null ? inside : [{ at: from, price: before }, ...inside]
}
