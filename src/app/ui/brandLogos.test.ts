import { describe, expect, it } from 'vitest'
import { logoOf } from './brandLogos'

// the ten largest banners, written as the Régie writes them
const BANNERS = [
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

describe('brand logos', () => {
  it.each(BANNERS)('%s has its logo', (banner) => {
    expect(logoOf(banner)).not.toBeNull()
  })

  it.each(['Costco', 'Mobil', 'Pétroles Maurice', 'esso', ''])('"%s" has none: it shows the pump', (banner) => {
    expect(logoOf(banner)).toBeNull()
  })

  it('a station with no banner has none either', () => {
    expect(logoOf(null)).toBeNull()
  })

  it.each(BANNERS)('%s ships with the app, as a picture that cannot load anything else', (banner) => {
    expect(logoOf(banner)!.src).toMatch(/^data:image\/(svg\+xml|webp)[;,]/)
  })

  it.each(BANNERS)('%s stays inside the disc, clear of its outline', (banner) => {
    const { width, height, down = 0 } = logoOf(banner)!
    // the disc's edge is 19 units from the middle; a logo keeps at least 3 of them free on every side
    expect(width / 2).toBeLessThanOrEqual(16)
    expect(height / 2 + Math.abs(down)).toBeLessThanOrEqual(16)
  })
})
