// Paints the relief images the styles use. Run it again (`npm run relief`) only if the relief itself changes.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { paintRelief } from './paint.mjs'

const OUT = new URL('../../src/app/styles/relief/', import.meta.url)
const IMAGES = [
  // the list's head, on a phone
  { name: 'list', width: 390, height: 340, seed: 7 },
  // the first-open screen, on a phone and on a wide screen
  { name: 'welcome', width: 390, height: 844, seed: 11 },
  { name: 'welcome-wide', width: 720, height: 450, seed: 11 },
]

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, check])
}

/** A PNG file from red-green-blue pixels. */
function png(width, height, pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8 bits per channel, RGB
  // each row starts with a byte saying how it is filtered: 0, not at all
  const rows = Buffer.alloc(height * (1 + width * 3))
  for (let y = 0; y < height; y++)
    rows.set(pixels.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const { name, width, height, seed } of IMAGES) {
  for (const theme of ['light', 'dark']) {
    const file = png(width, height, paintRelief(width, height, theme === 'dark', seed))
    writeFileSync(new URL(`${name}-${theme}.png`, OUT), file)
    console.log(`${name}-${theme}.png  ${(file.length / 1024).toFixed(1)} KB`)
  }
}
