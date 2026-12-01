// Where the prices come from: always in view on the main screen (PRODUCT.md, Brand Commitments).
// When the prices could not be refreshed, the line says since when they are out of date instead:
// the app never passes old prices off as current.
import { IconWarning } from './icons'

const day = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' })
const hour = new Intl.DateTimeFormat('fr-CA', { hour: 'numeric' })

interface Props {
  className: string
  /** where space is tight: the shortest wording that still says it */
  short?: boolean
  /** when the prices date from, if they are not current */
  outOfDateSince?: number | null
}

export function SourceLine({ className, short = false, outOfDateSince = null }: Props) {
  if (outOfDateSince != null) {
    return (
      <p className={className} data-out-of-date>
        <IconWarning />
        {short ? 'Prix' : 'Prix de la Régie'} pas à jour depuis le {day.format(outOfDateSince)} à{' '}
        {hour.format(outOfDateSince)}
      </p>
    )
  }
  return <p className={className}>Prix déclarés par les stations à {short ? 'la Régie' : 'la Régie de l’énergie'}</p>
}
