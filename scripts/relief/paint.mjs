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
/** How far an edge's highlight and its shadow reach, in px of the drawing. */
const HIGHLIGHT_REACH = 2
const SHADOW_REACH = 7

/**
 * Paints the relief and returns its pixels, three bytes (red, green, blue) each.
 * `width` and `height` are the size of the drawing; `scale` is how many pixels are painted for each of its px,
 * so the same drawing can be made sharp for dense screens and large windows.
 */
export function paintRelief(width, height, dark, seed, scale = 1) {
  const columns = Math.round(width * scale)
  const rows = Math.round(height * scale)
  const at = noise(seed)
  // the ground is cut into flat levels, like stacked sheets of paper
  const level = new Int8Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = column / scale
      const y = row / scale
      const h = at(x / 120, y / 120) + 0.35 * at(x / 52 + 9, y / 52 + 3) + (x / width - 0.5) * 0.5
      level[row * columns + column] = Math.floor((h * 0.62 + 0.5) * LEVELS)
    }
  }
  const base = dark ? [15, 17, 21] : [230, 232, 236]
  const highlight = dark ? 16 : 20
  const shadow = dark ? 9 : 34
  const pixels = new Uint8ClampedArray(columns * rows * 3)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const here = level[row * columns + column]
      let shade = (here - LEVELS / 2) * (dark ? 0.9 : 0.7)
      // light from the top left: an edge that rises towards it catches light, one that drops casts a soft shadow
      for (let k = 1; k <= SHADOW_REACH * scale; k++) {
        if (column - k < 0 || row - k < 0) break
        const step = here - level[(row - k) * columns + (column - k)]
        if (step === 0) continue
        const distance = Math.max(1, k / scale)
        if (step > 0) {
          if (distance <= HIGHLIGHT_REACH) shade += highlight / distance
        } else {
          shade -= shadow * (1 - (distance - 1) / SHADOW_REACH) * 0.55
        }
        break
      }
      const i = (row * columns + column) * 3
      pixels[i] = base[0] + shade
      pixels[i + 1] = base[1] + shade
      pixels[i + 2] = base[2] + shade * 1.05
    }
  }
  return { columns, rows, pixels }
}
