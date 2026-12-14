import { sameName, type Point } from '../domain/station'

export interface TripPlace extends Point {
  name: string
}

export interface IChercheFeature {
  index: string
  score?: number
  bbox?: [number, number, number, number]
  geometry?: { type: string; coordinates: unknown }
  properties: {
    nom?: string
    municipalite?: string
    renvoiNom?: string
    regAdmin?: string
  }
  highlight?: {
    title2?: string
  }
}

export interface PhotonFeature {
  geometry?: { coordinates?: [number, number] }
  properties?: {
    name?: string
    housenumber?: string
    street?: string
    district?: string
    city?: string
    state?: string
    type?: string
  }
}

const ICHERCHE = 'https://geoegl.msp.gouv.qc.ca/apis/icherche/geocode'
const ICHERCHE_TYPES =
  'adresses,anciennes-adresses,municipalites,anciennes-municipalites,lieux.toponyme.secteur,lieux.toponyme.lieux-habites'
const PHOTON = 'https://photon.komoot.io/api/'
const QUEBEC_BBOX = '-79.8,44.9,-57.1,62.6'
const POSTAL_RE = /^([GHJ]\d[A-Z])\s?(\d[A-Z]\d)$/i
const TRAILING_POSTAL_RE = /\s+[GHJ]\d[A-Z]\s?\d[A-Z]\d$/i

/** Full 6-character Quebec postal code, compact ("J3Y2P9"). */
export function postalCode(query: string) {
  const m = POSTAL_RE.exec(query.trim())
  return m ? `${m[1]}${m[2]}`.toUpperCase() : undefined
}

/** 3-character Quebec postal area only ("H2Y"). Full 6-character postal codes are located directly by iCherche. */
export function postalArea(query: string) {
  return /^([GHJ]\d[A-Z])$/i.exec(query.trim())?.[1].toUpperCase()
}

const stripHtml = (s?: string) => s?.replace(/<[^>]+>/g, '').trim() ?? ''

function centerOf(f: IChercheFeature): Point | null {
  if (f.bbox && f.bbox.length === 4 && f.bbox.every(Number.isFinite)) {
    return { lon: (f.bbox[0] + f.bbox[2]) / 2, lat: (f.bbox[1] + f.bbox[3]) / 2 }
  }
  if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
    const [lon, lat] = f.geometry.coordinates as number[]
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon }
  }
  return null
}

const cleanAddress = (raw: string) => raw.replace(TRAILING_POSTAL_RE, '').trim()
const townPart = (address: string) => {
  const i = address.lastIndexOf(',')
  return i >= 0 ? address.slice(i + 1).trim() : ''
}
const coordKey = ({ lat, lon }: Point) => `${Math.round(lat * 1e4)},${Math.round(lon * 1e4)}`

export function icherchePlaces(features: IChercheFeature[]): TripPlace[] {
  // Remember former-municipality names (e.g. Saint-Hubert) for addresses that share coordinates with a merged city (Longueuil).
  const formerByCoord = new Map<string, string>()
  for (const f of features) {
    if (f.index !== 'anciennes-adresses' || !f.properties.nom) continue
    const pt = centerOf(f)
    const oldTown = townPart(cleanAddress(f.properties.nom))
    if (pt && oldTown) formerByCoord.set(coordKey(pt), oldTown)
  }

  const seenNames = new Set<string>()
  const seenCoords = new Set<string>()
  const out: TripPlace[] = []

  for (const f of features) {
    const nom = f.properties.nom?.trim()
    const pt = centerOf(f)
    if (!nom || !pt) continue

    let label: string
    if (f.index === 'codes-postaux') {
      const compact = nom.replace(/\s+/g, '').toUpperCase()
      label = compact.length === 6 ? `Code postal ${compact.slice(0, 3)} ${compact.slice(3)}` : `Code postal ${nom}`
    } else if (f.index === 'zones-postales') {
      label = `Secteur postal ${nom.toUpperCase()}`
    } else if (f.index === 'adresses' || f.index === 'anciennes-adresses') {
      const cleaned = cleanAddress(nom)
      const currentTown = townPart(cleaned)
      const otherTown =
        f.index === 'adresses'
          ? formerByCoord.get(coordKey(pt))
          : f.properties.renvoiNom
            ? townPart(cleanAddress(f.properties.renvoiNom))
            : ''
      if (f.index === 'adresses' && otherTown && sameName(otherTown) !== sameName(currentTown)) {
        const street = cleaned.slice(0, cleaned.lastIndexOf(',')).trim()
        label = `${street}, ${otherTown} (${currentTown})`
      } else if (f.index === 'anciennes-adresses' && otherTown && sameName(otherTown) !== sameName(currentTown)) {
        label = `${cleaned} (${otherTown})`
      } else {
        label = cleaned
      }
    } else if (f.index === 'anciennes-municipalites') {
      const parent = f.properties.renvoiNom?.trim() || f.properties.regAdmin?.trim() || stripHtml(f.highlight?.title2)
      label = parent && sameName(parent) !== sameName(nom) ? `${nom}, ${parent}` : nom
    } else {
      const context =
        f.properties.municipalite?.trim() || f.properties.regAdmin?.trim() || stripHtml(f.highlight?.title2)
      label = context && sameName(context) !== sameName(nom) ? `${nom}, ${context}` : nom
    }

    const nameKey = sameName(label)
    const ptKey = coordKey(pt)
    if (seenNames.has(nameKey) || seenCoords.has(ptKey)) continue
    seenNames.add(nameKey)
    seenCoords.add(ptKey)
    out.push({ name: label, lat: pt.lat, lon: pt.lon })
    if (out.length >= 6) break
  }
  return out
}

export function photonPlaces(features: PhotonFeature[], query: string): TripPlace[] {
  const hasDigits = /\d/.test(query)
  const seen = new Set<string>()
  const out: TripPlace[] = []
  for (const f of features) {
    const p = f.properties
    const coords = f.geometry?.coordinates
    if (!p || !coords || coords.length < 2) continue
    const [lon, lat] = coords
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    if (!p.state || !/qu[eé]bec|^qc$/i.test(p.state.trim())) continue
    // Without a house number in the query, skip random businesses/houses so neighbourhoods stay clean.
    if (!hasDigits && p.type === 'house') continue
    const primary = p.housenumber && p.street ? `${p.housenumber} ${p.street}` : p.name || p.street
    if (!primary) continue
    const parts = [primary]
    for (const extra of [p.district, p.city]) {
      if (extra && !parts.some((x) => sameName(x) === sameName(extra))) parts.push(extra)
    }
    const label = parts.join(', ')
    const key = sameName(label)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ name: label, lat, lon })
    if (out.length >= 6) break
  }
  return out
}

async function queryICherche(q: string, type: string, limit: number, signal: AbortSignal) {
  const params = new URLSearchParams({ type, bbox: '1', limit: String(limit), q })
  const response = await fetch(`${ICHERCHE}?${params}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw new Error('Geocoder unavailable')
  return (await response.json()) as { features?: IChercheFeature[]; maxScore?: number }
}

async function queryPhoton(q: string, signal: AbortSignal): Promise<TripPlace[]> {
  try {
    const params = new URLSearchParams({ q, lang: 'fr', bbox: QUEBEC_BBOX, limit: '6' })
    const response = await fetch(`${PHOTON}?${params}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) return []
    const data = (await response.json()) as { features?: PhotonFeature[] }
    return photonPlaces(data.features ?? [], q)
  } catch {
    return []
  }
}

export async function findTripPlaces(query: string, signal: AbortSignal): Promise<TripPlace[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const code = postalCode(trimmed)
  if (code) {
    const exact = await queryICherche(code, 'codes-postaux', 3, signal)
    const places = icherchePlaces(exact.features ?? [])
    if (places.length) return places
    const area = await queryICherche(code.slice(0, 3), 'zones-postales', 2, signal)
    return icherchePlaces(area.features ?? [])
  }

  const area = postalArea(trimmed)
  if (area) {
    const data = await queryICherche(area, 'zones-postales', 2, signal)
    return icherchePlaces(data.features ?? [])
  }

  const data = await queryICherche(trimmed, ICHERCHE_TYPES, 10, signal)
  const features = data.features ?? []
  const places = icherchePlaces(features)

  // Fall back to OpenStreetMap (Photon) for informal neighbourhoods (e.g. Griffintown, Mile End, DIX30) that iCherche misses.
  const hasDigits = /\d/.test(trimmed)
  const onlyAddresses =
    features.length > 0 && features.every((f) => f.index === 'adresses' || f.index === 'anciennes-adresses')
  if (!places.length || (data.maxScore ?? 0) < 12 || (!hasDigits && onlyAddresses)) {
    const extra = await queryPhoton(trimmed, signal)
    if (extra.length) {
      const seen = new Set(extra.map((p) => sameName(p.name)))
      return [...extra, ...places.filter((p) => !seen.has(sameName(p.name)))].slice(0, 6)
    }
  }
  return places
}
