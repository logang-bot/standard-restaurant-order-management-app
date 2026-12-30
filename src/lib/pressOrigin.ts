/**
 * Remembers the last control that was pressed, so that what it opens can grow
 * out of it. A dialog may only open once the backend answers, and the entry of a
 * menu is gone by then, so its place is kept too.
 */

export interface PressedControl {
  element: Element
  /** Where it was when it was pressed. */
  place: DOMRect
}

const CONTROL = 'button, a, [role="button"], [role="menuitem"]'
const REMEMBERED_MS = 1500

let last: (PressedControl & { at: number }) | undefined

/** Starts to listen. Returns the undo. */
export function installPressOrigin(): () => void {
  document.addEventListener('pointerdown', remember, true)
  document.addEventListener('keydown', rememberKey, true)
  return () => {
    last = undefined
    document.removeEventListener('pointerdown', remember, true)
    document.removeEventListener('keydown', rememberKey, true)
  }
}

/** Unless it was too long ago to be why something opens now. */
export const pressedControl = (): PressedControl | undefined =>
  last && Date.now() - last.at <= REMEMBERED_MS ? last : undefined

/** Where it is now, or where it was if it is no longer in view. */
export function placeOf({ element, place }: PressedControl): DOMRect {
  const now = element.getBoundingClientRect()
  return element.isConnected && now.width > 0 ? now : place
}

function rememberKey(event: KeyboardEvent) {
  if (opensThings(event)) remember(event)
}

const opensThings = ({ key, shiftKey }: KeyboardEvent) =>
  key === 'Enter' || key === ' ' || key === 'ContextMenu' || (key === 'F10' && shiftKey)

function remember({ target }: Event) {
  const element = target instanceof Element ? target.closest(CONTROL) : null
  last = element ? { element, place: element.getBoundingClientRect(), at: Date.now() } : undefined
}
