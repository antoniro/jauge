import { describe, expect, it } from 'vitest'
import { logoOf } from './brandLogos'

// the ten largest banners, written as the Régie writes them: nine stations out of ten
const LARGEST = [
  'Esso',
  'Petro-Canada',
  'Shell',
  'Ultramar',
  'Harnois',
  'Irving',
  'Sonic',
  'Couche-Tard',
  'Crevier',
  'Canadian Tire',
]
// the smaller banners whose logo we could find at its owner's
const SMALLER = [
  'Nutrinor Énergies',
  'R.L.',
  'Costco',
  'Eko',
  'Paquet',
  'Mobil',
  'Pétro-T',
  'Bélisle',
  'Axco',
  'Sonerco',
  'Belzile',
  'Quickie',
  'Pétronor inc.',
  'Paddock',
  'Stinson',
  'MacEwen',
]
const BANNERS = [...LARGEST, ...SMALLER]

describe('brand logos', () => {
  it.each(BANNERS)('%s has its logo', (banner) => {
    expect(logoOf(banner)).not.toBeNull()
  })

  it.each(['Indépendant', 'Petroplus', 'Miraco', 'Super Gaz', 'Pétroles Maurice', 'esso', 'Belisle', ''])(
    '"%s" has none: it shows the pump',
    (banner) => {
      expect(logoOf(banner)).toBeNull()
    },
  )

  it('a station with no banner has none either', () => {
    expect(logoOf(null)).toBeNull()
  })

  it.each(LARGEST)('%s ships with the app, as a picture that cannot load anything else', (banner) => {
    expect(logoOf(banner)!.src).toMatch(/^data:image\/(svg\+xml|webp)[;,]/)
  })

  it.each(SMALLER)('%s is a file of the app itself, fetched only when a badge shows it', (banner) => {
    // a path on our own site, never another one; and not carried in the script, which every visit downloads
    expect(logoOf(banner)!.src).toMatch(/^\/(?!\/)[^:]*\.(svg|webp)(\?|$)/)
  })

  it('no two banners share a picture', () => {
    const pictures = BANNERS.map((banner) => logoOf(banner)!.src)
    expect(new Set(pictures).size).toBe(BANNERS.length)
  })

  it.each(BANNERS)('%s stays inside the disc, clear of its outline', (banner) => {
    const { width, height, down = 0 } = logoOf(banner)!
    // the disc's edge is 19 units from the middle; a logo keeps at least 3 of them free on every side
    expect(width / 2).toBeLessThanOrEqual(16)
    expect(height / 2 + Math.abs(down)).toBeLessThanOrEqual(16)
  })
})
