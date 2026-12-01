// The embossed "stacked paper" relief behind the first-open screen and the list's head (DESIGN.md).
// It is painted once by `npm run relief` and shipped as images: painting it in the browser cost a mid-range
// phone a noticeable fraction of a second at every start.

/** Smooth noise (Perlin's), the same for the same seed. */
function noise(seed) {
  const perm = new Uint8Array(512)
  let s = seed >>> 0
  const random = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const k = Math.floor(random() * (i + 1))
    ;[p[i], p[k]] = [p[k], p[i]]
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const gradient = (hash, x, y) => (hash & 1 ? -x : x) + (hash & 2 ? -y : y)
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
  return (x, y) => {
    const X = Math.floor(x) & 255
    const Y = Math.floor(y) & 255
    const fx = x - Math.floor(x)
    const fy = y - Math.floor(y)
    const u = fade(fx)
    const v = fade(fy)
    const a = gradient(perm[X + perm[Y]], fx, fy)
    const b = gradient(perm[X + 1 + perm[Y]], fx - 1, fy)
    const c = gradient(perm[X + perm[Y + 1]], fx, fy - 1)
    const d = gradient(perm[X + 1 + perm[Y + 1]], fx - 1, fy - 1)
    return a + u * (b - a) + v * (c - a + u * (a - b - c + d))
  }
}

const LEVELS = 9
/** How far an edge's highlight or shadow reaches, in px. */
const REACH = 7

/** Paints the relief and returns its pixels, three bytes (red, green, blue) each. */
export function paintRelief(width, height, dark, seed) {
  const at = noise(seed)
  // the ground is cut into flat levels, like stacked sheets of paper
  const level = new Int8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const h = at(x / 120, y / 120) + 0.35 * at(x / 52 + 9, y / 52 + 3) + (x / width - 0.5) * 0.5
      level[y * width + x] = Math.floor((h * 0.62 + 0.5) * LEVELS)
    }
  }
  const base = dark ? [15, 17, 21] : [230, 232, 236]
  const highlight = dark ? 16 : 20
  const shadow = dark ? 9 : 34
  const pixels = new Uint8ClampedArray(width * height * 3)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = level[y * width + x]
      let shade = (here - LEVELS / 2) * (dark ? 0.9 : 0.7)
      // light from the top left: an edge that rises towards it catches light, one that drops casts a soft shadow
      for (let k = 1; k <= REACH; k++) {
        if (x - k < 0 || y - k < 0) break
        const step = here - level[(y - k) * width + (x - k)]
        if (step > 0) {
          if (k <= 2) shade += highlight / k
          break
        }
        if (step < 0) {
          shade -= shadow * (1 - (k - 1) / REACH) * 0.55
          break
        }
      }
      const i = (y * width + x) * 3
      pixels[i] = base[0] + shade
      pixels[i + 1] = base[1] + shade
      pixels[i + 2] = base[2] + shade * 1.05
    }
  }
  return pixels
}
