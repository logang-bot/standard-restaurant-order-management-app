import { useEffect } from 'react'

const buttonOf = (target: EventTarget | null) => (target instanceof Element ? target.closest('button') : null)

/**
 * Keeps the second click of a double click from reaching something else. The
 * first one can close a dialog or a message that was above a dish, and the
 * dish would then be added. Two clicks on the same button still count as two.
 */
export function useSecondClick() {
  useEffect(() => {
    let first: Element | null = null
    // Not from the first click: there is none if its press closed something.
    const press = (event: MouseEvent) => {
      if (event.detail < 2) first = buttonOf(event.target)
    }
    const click = (event: MouseEvent) => {
      if (event.detail < 2 || buttonOf(event.target) === first) return
      event.preventDefault()
      event.stopPropagation()
    }
    document.addEventListener('mousedown', press, true)
    document.addEventListener('click', click, true)
    return () => {
      document.removeEventListener('mousedown', press, true)
      document.removeEventListener('click', click, true)
    }
  }, [])
}
