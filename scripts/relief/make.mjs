// Paints the relief images the styles use. Run it again (`npm run relief`) only if the relief itself changes.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { paintRelief } from './paint.mjs'

const OUT = new URL('../../src/app/styles/relief/', import.meta.url)
// `scale` is how many pixels are painted per px of the drawing: enough for the image to stay sharp on a phone's
// dense screen, and on a wide screen where the drawing is stretched to fill the window.
const IMAGES = [
  // the list's head, on a phone
  { name: 'list', width: 390, height: 340, seed: 7, scale: 2 },
  // the first-open screen, on a phone and on a wide screen
  { name: 'welcome', width: 390, height: 844, seed: 11, scale: 2 },
  { name: 'welcome-wide', width: 720, height: 450, seed: 11, scale: 3 },
]

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, check])
}

/**
 * A PNG file from red-green-blue pixels. The relief has only a few dozen colours, so each pixel is saved as
 * one byte pointing into a list of colours (a palette) instead of three: the files are several times smaller.
 */
function png(columns, rows, pixels) {
  const colours = new Map()
  // each row starts with a byte saying how it is filtered: 0, not at all
  const body = Buffer.alloc(rows * (1 + columns))
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = (row * columns + column) * 3
      const colour = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]
      if (!colours.has(colour)) colours.set(colour, colours.size)
      body[row * (1 + columns) + 1 + column] = colours.get(colour)
    }
  }
  if (colours.size > 256) throw new Error(`${colours.size} colours do not fit in a palette`)
  const palette = Buffer.from(
    [...colours.keys()].flatMap((colour) => [colour >> 16, (colour >> 8) & 255, colour & 255]),
  )
  const header = Buffer.alloc(13)
  header.writeUInt32BE(columns, 0)
  header.writeUInt32BE(rows, 4)
  header.set([8, 3, 0, 0, 0], 8) // 8 bits per pixel, palette
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', palette),
    chunk('IDAT', deflateSync(body, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const { name, width, height, seed, scale } of IMAGES) {
  for (const theme of ['light', 'dark']) {
    const { columns, rows, pixels } = paintRelief(width, height, theme === 'dark', seed, scale)
    const file = png(columns, rows, pixels)
    writeFileSync(new URL(`${name}-${theme}.png`, OUT), file)
    console.log(`${name}-${theme}.png  ${columns}×${rows}  ${(file.length / 1024).toFixed(1)} KB`)
  }
}
