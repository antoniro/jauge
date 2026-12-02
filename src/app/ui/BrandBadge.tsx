import { useState } from 'react'
import { logoOf } from './brandLogos'
import { IconBadgePump } from './icons'

/**
 * A station's banner in our own round white badge: the banner's real logo when we have it, untouched, and one plain
 * pump for every other station. Never initials, never a logo we drew.
 */
export function BrandBadge({ brand, size = 40 }: { brand: string | null; size?: number }) {
  // the smaller banners' logos are fetched; one that cannot be fetched leaves the pump, not an empty disc
  const [missing, setMissing] = useState<string | null>(null)
  const found = logoOf(brand)
  const logo = found && found.src !== missing ? found : null
  return (
    <svg
      className="brand-badge"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label={brand ?? 'Station indépendante'}
    >
      <circle cx="20" cy="20" r="19" className="brand-badge-disc" />
      {logo ? (
        <image
          href={logo.src}
          x={20 - logo.width / 2}
          y={20 - logo.height / 2 + (logo.down ?? 0)}
          width={logo.width}
          height={logo.height}
          onError={() => setMissing(logo.src)}
        />
      ) : (
        <IconBadgePump badge={size} />
      )}
      <circle cx="20" cy="20" r="19" className="brand-badge-ring" />
    </svg>
  )
}
