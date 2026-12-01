// Where to look: the person's own position, or a town found by name (accents and capitals do not matter).
import { useMemo, useState } from 'react'
import type { Town } from '../domain/places'
import { IconLocate, IconPinMark, IconSearch } from './icons'

const SHOWN_AT_ONCE = 40
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

interface Props {
  towns: Town[]
  locating: boolean
  onTown: (town: Town) => void
  onMyPosition: () => void
}

export function PlaceSearch({ towns, locating, onTown, onMyPosition }: Props) {
  const [query, setQuery] = useState('')
  const found = useMemo(() => {
    const wanted = plain(query.trim())
    return (wanted ? towns.filter((town) => plain(town.name).includes(wanted)) : towns).slice(0, SHOWN_AT_ONCE)
  }, [query, towns])
  /** Names that two towns share: those rows also say which region they are in. */
  const shared = useMemo(() => {
    const seen = new Set<string>()
    return new Set(towns.filter((town) => seen.size === seen.add(town.name).size).map((town) => town.name))
  }, [towns])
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
        {found.map((town) => (
          <li key={`${town.name}|${town.region}`}>
            <button className="place-row" onClick={() => onTown(town)}>
              <span className="place-row-icon">
                <IconPinMark />
              </span>
              <b>{town.name}</b>
              <small>
                {shared.has(town.name) && `${town.region} · `}
                {town.stations} {town.stations > 1 ? 'stations' : 'station'}
              </small>
            </button>
          </li>
        ))}
        {!found.length && <li className="place-none">Aucune station à cet endroit</li>}
      </ul>
    </div>
  )
}
