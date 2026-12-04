// What a row of the column unfolds to show, under it. It opens downward like a curtain, and folds back up: its
// content is laid out once, whole, and only uncovered, so nothing in it moves or reflows. It stays in the page
// while it folds back, even when another station has become the selected one meanwhile.
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { FOLD_MS } from '../motion'
import { useLinger } from '../useLinger'

interface Props {
  open: boolean
  className: string
  /** what it shows: only asked for while it is open, or folding back */
  children: () => ReactNode
}

export function Unfold({ open, className, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const there = useLinger(open, FOLD_MS)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (!open) return void delete el.dataset.open
    // it is in the page closed first: then it opens (styles/wide.css)
    void el.offsetHeight
    el.dataset.open = ''
  }, [open, there])
  if (!there) return null
  return (
    <div ref={box} className={`unfold ${className}`} inert={!open}>
      <div className="unfold-clip">
        <div className="unfold-inner">{children()}</div>
      </div>
    </div>
  )
}
