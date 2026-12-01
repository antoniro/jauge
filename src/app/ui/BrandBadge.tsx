import { useId } from 'react'

const BRAND_TONES: Record<string, [string, string]> = {
  Esso: ['#E4002B', '#1C3FA8'],
  'Petro-Canada': ['#E31837', '#F5F5F5'],
  Shell: ['#F7C600', '#DD1D21'],
  Ultramar: ['#0B56A4', '#FFD100'],
  Harnois: ['#E30613', '#2B2B2B'],
  Irving: ['#0E57A7', '#E31837'],
  Sonic: ['#E2001A', '#FFD500'],
  'Couche-Tard': ['#E31B23', '#F58220'],
  Crevier: ['#0A539B', '#E31837'],
  'Canadian Tire': ['#D8262E', '#1A7F3C'],
  Costco: ['#0B5DAA', '#E31837'],
  Mobil: ['#1C3FA8', '#E4002B'],
}
const NO_BRAND: [string, string] = ['#8A909A', '#C9CDD3']

function hash(text: string) {
  let h = 0
  for (const char of text) h = (h * 31 + char.charCodeAt(0)) >>> 0
  return h
}

/** Stands in for the real logos until they are added: a drop in the brand's usual colours. Never initials. */
export function BrandBadge({ brand, size = 40 }: { brand: string | null; size?: number }) {
  const id = useId()
  const h = hash(brand ?? '')
  const [main, second] = brand
    ? (BRAND_TONES[brand] ?? [`hsl(${h % 360} 62% 46%)`, `hsl(${(h * 7) % 360} 70% 62%)`])
    : NO_BRAND
  const mark = brand ? h % 3 : 3
  return (
    <svg
      className="brand-badge"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label={brand ?? 'Station indépendante'}
    >
      <defs>
        <clipPath id={id}>
          <path d="M20 8.5c4.6 5.2 7.4 9.2 7.4 13.2a7.4 7.4 0 0 1-14.8 0c0-4 2.8-8 7.4-13.2Z" />
        </clipPath>
      </defs>
      <circle cx="20" cy="20" r="19" className="brand-badge-disc" />
      <circle cx="20" cy="20" r="19" className="brand-badge-ring" />
      <g clipPath={`url(#${id})`}>
        <rect x="8" y="6" width="24" height="26" fill={main} />
        {mark === 0 && <rect x="8" y="21" width="24" height="12" fill={second} />}
        {mark === 1 && <path d="M8 26l12-7 12 7v8H8z" fill={second} />}
        {mark === 2 && <circle cx="20" cy="23" r="3.6" fill={second} />}
        {mark === 3 && <rect x="8" y="24" width="24" height="3" fill={second} />}
        <path
          d="M15.6 20.5c0-1.9 1-3.9 2.6-6"
          stroke="#fff"
          strokeOpacity=".55"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  )
}
