import { useLayoutEffect, useRef, useState } from 'react'
import { outOfView } from '@/lib/outOfView'

/** Counts the rows of a list that are scrolled out of view, as it changes. The
 *  list needs the `ref` and the `onScroll`. */
export function useOutOfView() {
  const list = useRef<HTMLUListElement>(null)
  const [above, setAbove] = useState(0)
  const [below, setBelow] = useState(0)

  function measure() {
    const rows = [...(list.current?.children ?? [])].map((row) => row.getBoundingClientRect())
    const out = list.current ? outOfView(rows, list.current.getBoundingClientRect()) : { above: 0, below: 0 }
    setAbove(out.above)
    setBelow(out.below)
  }

  // After every render, because a note or a quantity can move the rows too. The
  // same numbers don't cause another one.
  useLayoutEffect(measure)
  useLayoutEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return { list, above, below, onScroll: measure }
}
