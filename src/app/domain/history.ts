// A station's price history: one change per line, as saved by the collector (formats: docs/data.md).
import type { Fuel } from './station'

/** A price change: from `t` (milliseconds) on, the price is `p`. `null` means the station stopped selling the fuel. */
export interface Change {
  t: number
  p: number | null
}

/** Reads one monthly history file and keeps the lines of one fuel, oldest first. Lines that make no sense are dropped. */
export function parseHistory(csv: string, fuel: Fuel): Change[] {
  const out: Change[] = []
  for (const line of csv.split('\n')) {
    const [when, f, price] = line.trim().split(',')
    if (f !== fuel) continue
    const t = Date.parse(when)
    if (Number.isNaN(t)) continue
    const p = price === '' || price == null ? null : Number(price)
    if (p != null && !(p > 0)) continue
    out.push({ t, p })
  }
  return out.sort((a, b) => a.t - b.t)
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
export function priceAt(changes: Change[], t: number): number | null {
  let p: number | null = null
  for (const c of changes) {
    if (c.t <= t) p = c.p
    else break
  }
  return p
}

/** A price in force from `t` on. */
export interface Step {
  t: number
  p: number
}

/**
 * The line a chart draws for the period [from, to]: where it starts, then each price change after that.
 * It starts at `from` when a price was already in force then, and later when the history is younger than the period.
 * Empty when nothing is known. (A fuel that stopped being sold for a while keeps its last price on the line.)
 */
export function priceLine(changes: Change[], from: number, to: number): Step[] {
  const sold = changes.filter((c): c is Step => c.p != null)
  const before = priceAt(sold, from)
  const inside = sold.filter((c) => c.t > from && c.t <= to)
  return before == null ? inside : [{ t: from, p: before }, ...inside]
}
