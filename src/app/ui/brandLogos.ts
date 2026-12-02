// The banners' logos, as their owners publish them (src/app/assets/logos/LOGOS.md says where each file comes from).
// They are trademarks, not ours and not under the MIT licence: nothing here recolours, crops or redraws one. A logo is
// only scaled, and placed inside our own round badge.

// The ten largest banners, nine stations out of ten: their logos ship inside the app, so these badges never wait.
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
// The smaller banners, rarely on screen: each logo is a file of its own, fetched the first time a badge shows it.
import axco from '../assets/logos/axco.webp?no-inline'
import belisle from '../assets/logos/belisle.svg?no-inline'
import belzile from '../assets/logos/belzile.webp?no-inline'
import costco from '../assets/logos/costco.svg?no-inline'
import eko from '../assets/logos/eko.svg?no-inline'
import macewen from '../assets/logos/macewen.svg?no-inline'
import mobil from '../assets/logos/mobil.svg?no-inline'
import nutrinor from '../assets/logos/nutrinor.webp?no-inline'
import paddock from '../assets/logos/paddock.webp?no-inline'
import paquet from '../assets/logos/paquet.webp?no-inline'
import petroT from '../assets/logos/petro-t.webp?no-inline'
import petronor from '../assets/logos/petronor.webp?no-inline'
import quickie from '../assets/logos/quickie.webp?no-inline'
import rl from '../assets/logos/rl.webp?no-inline'
import sonerco from '../assets/logos/sonerco.webp?no-inline'
import stinson from '../assets/logos/stinson.webp?no-inline'

/** A logo and the room it takes in the badge, whose square is 40 units wide with the disc's edge at 19 from the middle. */
export type BrandLogo = {
  src: string
  width: number
  height: number
  /** Moved down by this much (up when negative), when the shape's weight is not in the middle of its box. */
  down?: number
}

// Sizes are set by eye so that every logo weighs about the same in the disc: a wide wordmark is shorter than a round
// mark, and a square needs more room around its corners than an oval. The name is the banner as the Régie writes it.
const LOGOS: Record<string, BrandLogo> = {
  Esso: { src: esso, width: 29, height: 20.4 },
  // the leaf fills the top of its box and leaves the bottom open
  'Petro-Canada': { src: petroCanada, width: 27, height: 15.8, down: 0.6 },
  Shell: { src: shell, width: 25, height: 23.2 },
  Ultramar: { src: ultramar, width: 22.5, height: 22.5 },
  Harnois: { src: harnois, width: 19.8, height: 22 },
  Irving: { src: irving, width: 30, height: 17.8 },
  Sonic: { src: sonic, width: 28, height: 15.3 },
  'Couche-Tard': { src: coucheTard, width: 26, height: 26.1 },
  Crevier: { src: crevier, width: 30, height: 18.2 },
  // a triangle pointing down carries its weight at the top
  'Canadian Tire': { src: canadianTire, width: 25, height: 22.2, down: 1.6 },

  'Nutrinor Énergies': { src: nutrinor, width: 26, height: 16.2 },
  // a triangle pointing up carries its weight at the bottom
  'R.L.': { src: rl, width: 27, height: 20.6, down: -1 },
  Costco: { src: costco, width: 31, height: 9.1 },
  Eko: { src: eko, width: 22.5, height: 22.5 },
  Paquet: { src: paquet, width: 27, height: 17.2 },
  Mobil: { src: mobil, width: 30, height: 9.2 },
  'Pétro-T': { src: petroT, width: 22, height: 22 },
  Bélisle: { src: belisle, width: 22.5, height: 22.4 },
  Axco: { src: axco, width: 22.5, height: 22.5 },
  Sonerco: { src: sonerco, width: 25, height: 20 },
  Belzile: { src: belzile, width: 30, height: 8.9 },
  Quickie: { src: quickie, width: 31, height: 11.3 },
  'Pétronor inc.': { src: petronor, width: 16.6, height: 25 },
  Paddock: { src: paddock, width: 30, height: 13.2 },
  Stinson: { src: stinson, width: 30, height: 15.7 },
  MacEwen: { src: macewen, width: 28, height: 14.3 },
}

/** The logo of a station's banner, when we have it. Every other station shows the pump. */
export function logoOf(brand: string | null): BrandLogo | null {
  return brand === null ? null : (LOGOS[brand] ?? null)
}
