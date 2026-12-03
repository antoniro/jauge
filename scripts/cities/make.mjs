// Lists the cities people know by name, for the map's bubbles: src/app/domain/knownCities.ts. A known city is a
// municipality of 40 000 residents or more in Québec's own list of municipalities (Répertoire des municipalités,
// ministère des Affaires municipales et de l'Habitation), which gives each one the population of the
// government's yearly decree.
// Run it again (`npm run cities`, after `npm run snapshot`) once a year, when the decree changes; it needs the network.
import { readFileSync, writeFileSync } from 'node:fs'
import { sameName, townKey } from '../../src/app/domain/station.ts'

const STATIONS = new URL('../../public/data/stations.json', import.meta.url)
const OUT = new URL('../../src/app/domain/knownCities.ts', import.meta.url)
const LIST = 'https://donneesouvertes.affmunqc.net/repertoire/MUN.csv'
/** A city people know by name has at least this many residents. */
const KNOWN_FROM = 40_000

/** The rows of a CSV file whose values are in double quotes ("" is a quote inside one). */
function rowsOf(text) {
  const rows = []
  let row = []
  let value = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') value += c
      else if (text[i + 1] === '"') value += text[++i]
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(value)
      value = ''
    } else if (c === '\n') {
      row.push(value)
      rows.push(row)
      row = []
      value = ''
    } else if (c !== '\r') value += c
  }
  if (value || row.length) rows.push([...row, value])
  return rows
}

const response = await fetch(LIST)
if (!response.ok) throw new Error(`${LIST}: ${response.status}`)
const [header, ...rows] = rowsOf((await response.text()).replace(/^﻿/, ''))
const column = (name) => {
  const index = header.indexOf(name)
  if (index < 0) throw new Error(`the list has no "${name}" column any more`)
  return index
}
const [NAME, REGION, RESIDENTS] = ['munnom', 'regadm', 'mpopul'].map(column)

// The list writes a region "Saguenay--Lac-Saint-Jean (02)", the Régie "Saguenay-Lac-Saint-Jean": the key of a
// town is its name and its region as the Régie writes it (station.ts), so each city is given the Régie's.
const stations = JSON.parse(readFileSync(STATIONS, 'utf8')).stations.map((s) => ({ address: s.a, region: s.r }))
const regions = new Map(stations.map((s) => [sameName(s.region), s.region]))
const towns = new Set(stations.map(townKey))

const cities = rows
  .map((row) => ({ name: row[NAME], listed: row[REGION], residents: Number(row[RESIDENTS]) }))
  .filter(({ residents }) => residents >= KNOWN_FROM)
  .sort((a, b) => b.residents - a.residents)
  .map(({ name, listed, residents }) => {
    const region = regions.get(sameName(listed.replace(/\s*\(\d+\)$/, '').replace(/-+/g, '-')))
    if (!region) throw new Error(`${name}: the Régie has no region like "${listed}"`)
    // a city none of whose stations writes its name this way would never be recognised on the map
    if (!towns.has(townKey({ address: `, ${name}`, region })))
      throw new Error(`${name}: no station is in a town of that name`)
    return [name, region, residents]
  })
if (cities.length < 20)
  throw new Error(`only ${cities.length} cities of ${KNOWN_FROM} residents or more: the list changed`)

const quoted = (text) => (text.includes("'") ? `"${text}"` : `'${text}'`)
writeFileSync(
  OUT,
  `// The cities people know by name: the municipalities of ${KNOWN_FROM.toLocaleString('en').replace(',', ' ')} residents or more, with how many live there. On the map
// the bubble of one of them is not hidden by the bubble of a place people know less (areas.ts). Written by
// \`npm run cities\` (scripts/cities/make.mjs) from the Répertoire des municipalités du Québec, ministère des
// Affaires municipales et de l'Habitation (CC BY 4.0), read on ${new Date().toISOString().slice(0, 10)}: do not edit by hand.
import { townKeyOf } from './station'

const CITIES: [name: string, region: string, residents: number][] = [
${cities.map(([name, region, residents]) => `  [${quoted(name)}, ${quoted(region)}, ${residents}],`).join('\n')}
]

/** How many people live in each known city, by the key of the town (\`townKey\`). */
export const KNOWN_CITIES: ReadonlyMap<string, number> = new Map(
  CITIES.map(([name, region, residents]) => [townKeyOf(name, region), residents]),
)
`,
)
console.log(`${cities.length} cities written`)
