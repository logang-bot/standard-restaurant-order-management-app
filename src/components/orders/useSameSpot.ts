import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'

const AFTER_MS = 1000
/** A finger is never quite still. */
const NEAR_PX = 8

interface Spot {
  x: number
  y: number
}

/** The place whose tiles moved, until when a tap there is one more of the same,
 *  and what that is. Without it, the tap does nothing. */
interface Moved<T> extends Spot {
  until: number
  cause: T | undefined
}

/**
 * When the order appears or goes away, the tiles move under the pointer. For a
 * second, this keeps a tap in the same place from reaching what is there now: it
 * is one more of what made the order appear, or nothing.
 */
export function useSameSpot<T>({ inView, onAgain }: { inView: boolean; onAgain: (cause: T) => void }) {
  /** The last press, unless a key came after it. */
  const pressed = useRef<Spot>(undefined)
  const moved = useRef<Moved<T>>(undefined)
  const cause = useRef<T>(undefined)
  const wasInView = useRef(inView)

  useLayoutEffect(() => {
    if (wasInView.current === inView) return
    wasInView.current = inView
    const spot = pressed.current
    moved.current = spot && { ...spot, until: Date.now() + AFTER_MS, cause: cause.current }
    cause.current = undefined
  }, [inView])

  const again = useEffectEvent(() => {
    if (moved.current?.cause !== undefined) onAgain(moved.current.cause)
  })
  useEffect(() => listenForTaps({ pressed, isTaken: (tap) => isStillThere(tap, moved.current), onTaken: () => again() }), [])

  /** What the order will appear because of. */
  return (reason: T) => void (cause.current = reason)
}

const isStillThere = (tap: MouseEvent, moved: Moved<unknown> | undefined) =>
  !!moved &&
  tap.button === 0 &&
  Date.now() < moved.until &&
  Math.hypot(tap.clientX - moved.x, tap.clientY - moved.y) <= NEAR_PX

interface Taps {
  pressed: { current: Spot | undefined }
  isTaken: (press: MouseEvent) => boolean
  /** A whole tap was taken. */
  onTaken: () => void
}

/** Takes taps before anything else hears of them, from their press to their
 *  click. On the window, because `useSecondClick` listens on the document. */
function listenForTaps({ pressed, isTaken, onTaken }: Taps) {
  let taking = false
  const press = (event: PointerEvent) => {
    taking = isTaken(event)
    if (taking) return stop(event)
    pressed.current = { x: event.clientX, y: event.clientY }
  }
  // A field that is there now would take the focus.
  const mouseDown = (event: MouseEvent) => taking && stop(event)
  const click = (event: MouseEvent) => {
    // One from the keyboard goes to what has the focus.
    if (!taking || event.detail === 0) return
    taking = false
    stop(event)
    onTaken()
  }
  const forget = () => void (pressed.current = undefined)

  const listeners = { pointerdown: press, mousedown: mouseDown, click, keydown: forget }
  for (const [type, listener] of Object.entries(listeners)) window.addEventListener(type, listener as EventListener, true)
  return () => {
    for (const [type, listener] of Object.entries(listeners)) window.removeEventListener(type, listener as EventListener, true)
  }
}

function stop(event: Event) {
  event.preventDefault()
  event.stopPropagation()
}
