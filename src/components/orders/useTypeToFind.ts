import { useEffect, useEffectEvent, type RefObject } from 'react'

/** Whether an element takes typed text. A radio button is an input too. */
function takesText(element: Element | null): boolean {
  return !!element?.closest('textarea, select, input:not([type="radio"], [type="checkbox"])')
}

/** Dialogs and popovers, also the PIN pad, and menus, where letters choose an
 *  entry. Not the ones that are closing. */
const isSomethingOpen = () =>
  document.querySelector(':is([role="dialog"], [role="menu"])[data-state="open"]') !== null

/**
 * Typing anywhere outside a field goes to the search. It only moves the focus
 * there and lets the browser insert the character, so accents and the rest work
 * as in any field.
 */
export function useTypeToFind(
  field: RefObject<HTMLInputElement | null>,
  {
    startsAgain,
    onEscape,
  }: {
    /** The next character starts a new search instead of adding to this one. */
    startsAgain: () => boolean
    onEscape: () => void
  },
) {
  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    const input = field.current
    if (!input || event.ctrlKey || event.altKey || event.metaKey) return
    const inField = document.activeElement === input
    if ((!inField && takesText(document.activeElement)) || isSomethingOpen()) return
    if (event.key === 'Escape') return onEscape()
    // A space presses the button that has the focus.
    if ([...event.key].length !== 1 || event.key === ' ') return
    const again = startsAgain()
    if (inField && !again) return
    input.focus()
    if (again) input.select()
    else input.setSelectionRange(input.value.length, input.value.length)
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyDown(event)
    // Before a dialog hears of it: it could close and be gone from the page, and
    // its Esc would also clear the search. After the window, where the hidden
    // screen stops every event.
    document.addEventListener('keydown', listener, true)
    return () => document.removeEventListener('keydown', listener, true)
  }, [])
}
