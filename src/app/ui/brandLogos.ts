// The logos of the ten largest banners, as their owners publish them (src/app/assets/logos/LOGOS.md says where each
// file comes from). They are trademarks, not ours and not under the MIT licence: nothing here recolours, crops or
// redraws one. A logo is only scaled, and placed inside our own round badge.
import canadianTire from '../assets/logos/canadian-tire.webp?inline'
import coucheTard from '../assets/logos/couche-tard.svg?inline'
import crevier from '../assets/logos/crevier.svg?inline'
import esso from '../assets/logos/esso.svg?inline'
import harnois from '../assets/logos/harnois.webp?inline'
import irving from '../assets/logos/irving.svg?inline'
import petroCanada from '../assets/logos/petro-canada.svg?inline'
import shell from '../assets/logos/shell.svg?inline'
import sonic from '../assets/logos/sonic.webp?inline'
import ultramar from '../assets/logos/ultramar.webp?inline'

/** A logo and the room it takes in the badge, whose square is 40 units wide with the disc's edge at 19 from the middle. */
export type BrandLogo = {
  src: string
  width: number
  height: number
  /** Moved down by this much, when the shape's weight is not in the middle of its box. */
  down?: number
}

// Sizes are set by eye so that every logo weighs about the same in the disc: a wide wordmark is shorter than a round
// mark, and a square needs more room around its corners than an oval. The name is the banner as the Régie writes it.
const LOGOS: Record<string, BrandLogo> = {
  Esso: { src: esso, width: 29, height: 20.4 },
  'Petro-Canada': { src: petroCanada, width: 25, height: 18.7 },
  Shell: { src: shell, width: 25, height: 23.2 },
  Ultramar: { src: ultramar, width: 22.5, height: 22.5 },
  Harnois: { src: harnois, width: 19.8, height: 22 },
  Irving: { src: irving, width: 30, height: 17.8 },
  Sonic: { src: sonic, width: 28, height: 15.3 },
  'Couche-Tard': { src: coucheTard, width: 26, height: 26.1 },
  Crevier: { src: crevier, width: 30, height: 18.2 },
  // a triangle pointing down carries its weight at the top
  'Canadian Tire': { src: canadianTire, width: 25, height: 22.2, down: 1.6 },
}

/** The logo of a station's banner, when it is one of the ten we have. Every other station shows the pump. */
export function logoOf(brand: string | null): BrandLogo | null {
  return brand === null ? null : (LOGOS[brand] ?? null)
}
