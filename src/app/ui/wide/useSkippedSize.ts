// Wide screens: the rows of the list and the cards of the column that are out of view are skipped (styles/wide.css:
// content-visibility), not laid out nor drawn until they come near, so that whatever moves in the column only costs
// the few in view. Skipped, one keeps the height it had; one never drawn yet stands at the height this measures, on
// one in view, so that the column is as tall as it will be and nothing jumps when they come in.
import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'

/**
 * Keeps `variable` on `box` at the height of its children (their content, without their padding), measured on a
 * plain one in view whenever one changes size (a narrower window, the first showing, the fonts arriving). `plain`
 * says which can be measured: not one that is taller for a while, its details open.
 */
export function useSkippedSize(box: RefObject<HTMLElement | null>, variable: string, plain: (el: Element) => boolean) {
  useLayoutEffect(() => {
    const parent = box.current
    if (!parent) return
    const children = [...parent.children] as HTMLElement[]
    const measure = () => {
      // (one skipped has its content skipped, not itself)
      const one = children.find(
        (el) => plain(el) && el.firstElementChild?.checkVisibility({ contentVisibilityAuto: true }),
      )
      if (!one) return
      const style = getComputedStyle(one)
      const height = one.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      const size = `${height}px`
      if (parent.style.getPropertyValue(variable) !== size) parent.style.setProperty(variable, size)
    }
    // (one unfolding its details changes size on every frame: only a plain one says something)
    const resized = new ResizeObserver((changed) => changed.some((entry) => plain(entry.target)) && measure())
    for (const el of children) resized.observe(el)
    return () => resized.disconnect()
  })
}
