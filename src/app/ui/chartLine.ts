// The shape of the price chart's line.
export interface XY {
  x: number
  y: number
}

const n = (value: number) => value.toFixed(1)

/**
 * A smooth line through price steps: flat while the price holds, a soft ramp at each change.
 * The ramp only bends between the two prices, so the line never rises above or dips below a real one,
 * and ramps of changes that are close in time shrink so they never run into each other.
 * `steps` are in chart units, oldest first; the line runs on to `endX`. `ramp` is half a ramp's width.
 */
export function linePath(steps: XY[], endX: number, ramp: number): string {
  if (!steps.length) return ''
  let path = `M${n(steps[0].x)} ${n(steps[0].y)}`
  for (let i = 1; i < steps.length; i++) {
    const before = steps[i - 1]
    const { x, y } = steps[i]
    const nextX = steps[i + 1]?.x ?? endX
    const half = Math.max(0.5, Math.min(ramp, (x - before.x) / 2, (nextX - x) / 2))
    path += `H${n(x - half)}C${n(x)} ${n(before.y)} ${n(x)} ${n(y)} ${n(x + half)} ${n(y)}`
  }
  return `${path}H${n(endX)}`
}
