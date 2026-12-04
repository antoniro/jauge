import { motion } from 'motion/react'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
const SPRING = { type: 'spring', stiffness: 170, damping: 24, mass: 0.9 } as const

/**
 * A number whose digits roll into place like a pump display. Only transforms are animated.
 * With `settled`, it shows its value from the start instead of rolling up to it: for a control that opens with its
 * value (the litres stepper), where only a change made by the person should roll.
 */
export function Odometer({ value, settled }: { value: string; settled?: boolean }) {
  const chars = [...value]
  return (
    <span className="odometer" role="text" aria-label={value}>
      {chars.map((char, i) => {
        const fromRight = chars.length - i // keyed from the right, so units stay put when a digit is added
        const digit = DIGITS.indexOf(char)
        if (digit < 0) {
          return (
            <span key={`s${fromRight}`} className="odometer-symbol" aria-hidden>
              {char === ' ' ? ' ' : char}
            </span>
          )
        }
        return (
          <span key={`d${fromRight}`} className="odometer-digit" aria-hidden>
            <motion.span
              className="odometer-strip"
              initial={settled ? false : { y: '0em' }}
              animate={{ y: `${-digit}em` }}
              transition={{ ...SPRING, delay: Math.min(0.18, (fromRight - 1) * 0.03) }}
            >
              {DIGITS.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </motion.span>
          </span>
        )
      })}
    </span>
  )
}
