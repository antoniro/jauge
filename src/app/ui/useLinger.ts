import { useEffect, useState } from 'react'

/** True while `on` is, and for `ms` after it stops being so: what folds away stays in the page while it does. */
export function useLinger(on: boolean, ms: number) {
  const [kept, setKept] = useState(on)
  if (on && !kept) setKept(true)
  useEffect(() => {
    if (on) return
    const gone = setTimeout(() => setKept(false), ms)
    return () => clearTimeout(gone)
  }, [on, ms])
  return on || kept
}
