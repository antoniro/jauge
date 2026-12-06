// A station as the Régie lists it, and how its name and address are written. Terms: GLOSSARY.md.
export type Fuel = 'R' | 'S' | 'D'
export const FUELS: Fuel[] = ['R', 'S', 'D']

export interface Point {
  lat: number
  lon: number
}

export interface Station extends Point {
  id: string
  name: string
  /** the banner it sells under; null for an independent */
  brand: string | null
  /** "230 av. Murdoch, Rouyn-Noranda" */
  address: string
  /** its administrative region */
  region: string
  /** posted price per fuel type, in cents per litre */
  prices: Partial<Record<Fuel, number>>
  /** per fuel type, when its posted price last changed (milliseconds) */
  changedAt: Partial<Record<Fuel, number>>
}

/** What a station is called on screen: its banner, or its own name when it has none. */
export const stationName = (s: Station) => s.brand ?? s.name

/** A Costco station: its gas is for members only (the "J'ai une carte Costco" setting). */
export const isCostco = (s: Station) => s.brand === 'Costco'

/** From this many whole days without a change, a posted price is marked as stale: it may no longer be up to date. */
export const STALE_PRICE_DAYS = 3
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * How many whole days a station's posted price for this fuel has gone without changing, when that is
 * STALE_PRICE_DAYS or more; null for a younger price, or when nobody knows.
 */
export function stalePriceDays(s: Station, fuel: Fuel, now: number): number | null {
  const changedAt = s.changedAt[fuel]
  if (changedAt == null || s.prices[fuel] == null) return null
  const days = Math.floor((now - changedAt) / DAY_MS)
  return days >= STALE_PRICE_DAYS ? days : null
}

/** The words that stay in lower case inside a French place name: "Saint-Roch-de-l'Achigan", "Venise-en-Québec". */
const SMALL_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'à', 'au', 'aux'])
const capitalised = (word: string) => word.charAt(0).toLocaleUpperCase('fr') + word.slice(1)
const written = new Map<string, string>()

/**
 * A place name written the way French place names are: a capital on every word but the small ones inside the
 * name ("Sainte-Catherine-de-la-Jacques-Cartier", "Val-d'Or", "L'Île-Perrot"). The Régie writes some towns in
 * capitals, shortens "Saint" now and then, and adds what a merged town is made of: "SAINT-ROCH-DE-L'ACHIGAN",
 * "St-Jean-sur-Richelieu", "Hemmingford (village & canton)".
 */
export function placeName(asWritten: string): string {
  const known = written.get(asWritten)
  if (known != null) return known
  let name = asWritten
    .trim()
    .replace(/\s*\([^)]*\)$/, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/(^|[\s-])st(e?)-/gi, '$1Saint$2-')
  // all in capitals (or with none), the capitals say nothing: start again from small letters
  const capitals = name.replace(/[^\p{Lu}]/gu, '').length
  const smalls = name.replace(/[^\p{Ll}]/gu, '').length
  const recased = capitals > smalls || capitals === 0
  if (recased) name = name.toLocaleLowerCase('fr')
  // words, each with what comes before it: a space, a hyphen, or a dash that starts another name ("Rosemont–La Petite-Patrie")
  name = name.replace(/(^|[\s\-–—]+)([^\s\-–—]+)/gu, (_all, before: string, word: string) => {
    const starts = before === '' || /[–—]/.test(before)
    const elided = /^([ld])(['’])(.+)$/i.exec(word)
    if (elided) {
      const [, letter, apostrophe, rest] = elided
      return before + (starts ? letter.toUpperCase() : letter.toLowerCase()) + apostrophe + capitalised(rest)
    }
    if (!starts && SMALL_WORDS.has(word.toLocaleLowerCase('fr'))) return before + word.toLocaleLowerCase('fr')
    // a word after a space is left as it was written, unless the capitals said nothing ("Gouvernement régional")
    if (!recased && /\s$/.test(before)) return before + word
    const whole = capitalised(word)
    return before + (recased ? whole.replace(/^Mc(\p{L})/u, (_mc, next: string) => `Mc${next.toUpperCase()}`) : whole)
  })
  written.set(asWritten, name)
  return name
}

/** "37 rue Ontario, CP 69, Notre-Dame-du-Nord": the street comes first and the town last, whatever is in between. */
function addressParts(address: string) {
  const parts = address.split(',').map((part) => part.trim())
  const street = parts[0]
  return { street, town: parts.length > 1 ? placeName(parts[parts.length - 1]) : '' }
}

/** The town a station's address ends with. */
export const townOf = (s: Pick<Station, 'address'>) => addressParts(s.address).town

/** A name without capitals or accents, a space and a hyphen being the same: how two spellings of one place compare. */
export const sameName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/’/g, "'")
    .replace(/[\s\-–—]+/g, '-')

/**
 * What tells one town from another: its name, however it is spelled ("RIVIERE-DU-LOUP" and "Rivière-du-Loup" are
 * one town), and its region, since two towns can share a name.
 */
export const townKey = (s: Pick<Station, 'address' | 'region'>) => townKeyOf(townOf(s), s.region)
/** The same, from a town's name and its region. */
export const townKeyOf = (town: string, region: string) => `${sameName(town)}|${region}`

/** The name of a town as most of its stations write it, with its accents when some leave them out. */
export function townName(stations: Station[]): string {
  const spellings = new Map<string, number>()
  for (const s of stations) spellings.set(townOf(s), (spellings.get(townOf(s)) ?? 0) + 1)
  const accents = (name: string) => name.normalize('NFD').length - name.length
  return [...spellings]
    .sort(([a, na], [b, nb]) => nb - na || accents(b) - accents(a) || (a < b ? -1 : 1))
    .map(([name]) => name)[0]
}

/** Street and town, as shown under a station's name. */
export function stationWhere(s: Station) {
  const { street, town } = addressParts(s.address)
  return town ? `${street}, ${town}` : street
}
