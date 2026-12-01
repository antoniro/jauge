// Keeping the map readable: two things never sit on top of each other, and the more important one keeps the space.
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

/** Takes the space for `box` and says so, unless something already has it. Call it for the most important things first. */
export function claim(taken: Box[], box: Box): boolean {
  if (taken.some((other) => overlap(other, box))) return false
  taken.push(box)
  return true
}
