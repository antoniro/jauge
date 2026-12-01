// Where the prices come from: always in view on the main screen (PRODUCT.md, Brand Commitments).
// When the prices could not be refreshed, the line also says when they date from: the app never passes
// old prices off as current.
const day = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' })
const hour = new Intl.DateTimeFormat('fr-CA', { hour: 'numeric' })

interface Props {
  className: string
  /** where space is tight: "la Régie" for "la Régie de l’énergie" */
  short?: boolean
  /** when the prices date from, if they are not current */
  staleSince?: number | null
}

export function SourceLine({ className, short = false, staleSince = null }: Props) {
  const regie = short ? 'la Régie' : 'la Régie de l’énergie'
  if (staleSince != null) {
    return (
      <p className={className} data-stale>
        Prix du {day.format(staleSince)} à {hour.format(staleSince)}, déclarés à {regie}
      </p>
    )
  }
  return <p className={className}>Prix déclarés par les stations à {regie}</p>
}
