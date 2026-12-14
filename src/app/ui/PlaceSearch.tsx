// Where to look: the person's own position, or a town or neighbourhood found by name (accents, hyphens and capitals do not matter).
import { useMemo, useState } from 'react'
import { placeMatchKey, townPartPlaces, type Place, type Town } from '../domain/places'
import { IconFlag, IconLocate, IconPinMark, IconSearch } from './icons'

const SHOWN_AT_ONCE = 40

interface Props {
  towns: Town[]
  locating: boolean
  onTown: (place: Place) => void
  onMyPosition: () => void
  onTrip: () => void
}

export function PlaceSearch({ towns, locating, onTown, onMyPosition, onTrip }: Props) {
  const [query, setQuery] = useState('')
  const parts = useMemo(() => townPartPlaces(towns), [towns])
  /** Names that two towns share: those rows also say which region they are in. */
  const shared = useMemo(() => {
    const seen = new Set<string>()
    return new Set(towns.filter((town) => seen.size === seen.add(town.name).size).map((town) => town.name))
  }, [towns])
  const found = useMemo(() => {
    const wanted = placeMatchKey(query.trim())
    if (!wanted) {
      return towns.slice(0, SHOWN_AT_ONCE).map((town) => ({
        key: `${town.name}|${town.region}`,
        place: town as Place,
        detail: `${shared.has(town.name) ? `${town.region} · ` : ''}${town.stations} ${town.stations > 1 ? 'stations' : 'station'}`,
      }))
    }
    const matches = [
      ...towns
        .filter((town) => placeMatchKey(town.name).includes(wanted))
        .map((town) => ({
          key: `${town.name}|${town.region}`,
          place: town as Place,
          detail: `${shared.has(town.name) ? `${town.region} · ` : ''}${town.stations} ${town.stations > 1 ? 'stations' : 'station'}`,
          exact: placeMatchKey(town.name) === wanted,
          starts: placeMatchKey(town.name).startsWith(wanted),
        })),
      ...parts
        .filter((part) => placeMatchKey(part.name).includes(wanted))
        .map((part) => ({
          key: `part|${part.name}|${part.parent}`,
          place: part as Place,
          detail: part.parent,
          exact: placeMatchKey(part.name) === wanted,
          starts: placeMatchKey(part.name).startsWith(wanted),
        })),
    ]
    matches.sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.starts) - Number(a.starts))
    return matches.slice(0, SHOWN_AT_ONCE)
  }, [query, towns, parts, shared])
  return (
    <div className="place-search">
      <label className="search-field">
        <IconSearch />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ville ou village"
          aria-label="Chercher une ville ou un village"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
      </label>
      <ul>
        <li>
          <button className="place-row me" aria-busy={locating} onClick={onMyPosition}>
            <span className={`place-row-icon${locating ? ' spinning' : ''}`}>
              <IconLocate />
            </span>
            <b>Ma position</b>
          </button>
        </li>
        <li>
          <button className="place-row" onClick={onTrip}>
            <span className="place-row-icon">
              <IconFlag />
            </span>
            <b>Sur mon trajet</b>
          </button>
        </li>
        {found.map(({ key, place, detail }) => (
          <li key={key}>
            <button className="place-row" onClick={() => onTown(place)}>
              <span className="place-row-icon">
                <IconPinMark />
              </span>
              <b>{place.name}</b>
              {detail && <small>{detail}</small>}
            </button>
          </li>
        ))}
        {!found.length && <li className="place-none">Aucune station à cet endroit</li>}
      </ul>
    </div>
  )
}
