import { motion } from 'motion/react'

/** A short message that shows for a moment, like a position that could not be found. */
export function Toast({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <motion.p className="toast" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
      {text}
    </motion.p>
  )
}
