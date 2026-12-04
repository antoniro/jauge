// The springs things move with (DESIGN.md, Motion). With reduced motion, every movement is instant instead.
export const SPRING = { type: 'spring', stiffness: 330, damping: 34 } as const
export const STILL = { duration: 0 } as const
/**
 * Wide screens: what details show stays in the page this long, in ms, while they fold back into their card or their
 * row (styles/wide.css folds them in 0.22 s).
 */
export const FOLD_MS = 250
