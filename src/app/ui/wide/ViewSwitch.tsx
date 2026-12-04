// The two ways the column shows the ranked stations, side by side: the list, or the same stations as cards.
// The one in use is filled in, and the fill slides to the other.
import type { ReactNode } from 'react'
import { IconCards, IconList } from '../icons'

export type View = 'list' | 'cards'

const SIDES: { value: View; label: string; icon: ReactNode }[] = [
  { value: 'list', label: 'Liste', icon: <IconList /> },
  { value: 'cards', label: 'Fiches', icon: <IconCards /> },
]

export function ViewSwitch({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div className="view-switch" role="radiogroup" aria-label="Affichage des stations" data-view={view}>
      {SIDES.map((side) => (
        <button
          key={side.value}
          role="radio"
          aria-checked={view === side.value}
          tabIndex={view === side.value ? 0 : -1}
          onClick={() => onChange(side.value)}
          onKeyDown={(e) => {
            // as in any group of two: the arrows go to the other side, and the keyboard goes with them
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            e.stopPropagation()
            onChange(side.value === 'list' ? 'cards' : 'list')
            const other =
              side.value === 'list' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling
            if (other instanceof HTMLElement) other.focus()
          }}
        >
          {side.icon}
          {side.label}
        </button>
      ))}
    </div>
  )
}
