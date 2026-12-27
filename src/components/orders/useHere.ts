import { useEffect, useRef } from 'react'

/** Whether the view is still there, for an answer that arrives later. */
export function useHere() {
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  return here
}
