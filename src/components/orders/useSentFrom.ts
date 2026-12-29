import { useEffect, useRef, useState } from 'react'

/** Gives the focus back to what had it when the order was sent. */
export function useSentFrom() {
  const from = useRef<Element>(null)
  /** Goes up with each refusal, to give the focus back once for each. */
  const [refusals, setRefusals] = useState(0)
  const returnFocus = () => {
    if (from.current instanceof HTMLElement) from.current.focus()
  }
  // Once the bar is shown again as it was: it takes no focus while it is inert.
  useEffect(() => {
    if (refusals > 0) returnFocus()
  }, [refusals])

  return {
    remember: () => void (from.current = document.activeElement),
    returnFocus,
    returnAfterRefusal: () => setRefusals((n) => n + 1),
  }
}
