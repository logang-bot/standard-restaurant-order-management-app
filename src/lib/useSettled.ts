import { useEffect } from 'react'

/** After the last character. */
const WAIT_MS = 150

/** Calls `action` once what is typed has stopped changing, unless it is empty. */
export function useSettled(text: string, action: () => void) {
  useEffect(() => {
    if (!text) return
    const timer = setTimeout(action, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text, action])
}
