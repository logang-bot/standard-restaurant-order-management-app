import { useComposedRefs } from 'radix-ui/internal'
import { useLayoutEffect, useRef, type Ref } from 'react'
import { animateAway, leavingCopy } from '@/lib/leavingCopy'
import { canMove, EASE_OUT } from '@/lib/motion'
import { placeOf, pressedControl, type PressedControl } from '@/lib/pressOrigin'

const OPENING = { duration: 360, easing: EASE_OUT }
const CLOSING = { duration: 240, easing: 'cubic-bezier(0.5, 0, 0.75, 0.2)' }
const FROM_THE_MIDDLE = 'scale(0.86)'
/** So that it is seen from the start, also when it comes from a tiny button. */
const SMALLEST_SCALE = 0.05
const LEAVING_DIALOGS = '[data-leaving][data-slot="dialog-content"]'

/** At the control, whole, and in its place. */
type Frames = [Keyframe, Keyframe, Keyframe]

/** How many dialogs have opened, to know if one opened while another closed. */
let openedCount = 0

/** Has a dialog grow out of the control that opened it, and go back into it when
 *  it leaves the page. Gives the ref for its element. */
export const useDialogZoom = (given: Ref<HTMLDivElement> | undefined) => useWhileInPage(given, growOutOfControl)

/** Has the backdrop of a dialog fade when it leaves the page. */
export const useBackdropFade = (given: Ref<HTMLDivElement> | undefined) => useWhileInPage(given, fadeWhenGone)

/** Calls `enter` with an element when it enters the page, and what that returns
 *  right before it leaves, while it can still be measured. */
function useWhileInPage(given: Ref<HTMLDivElement> | undefined, enter: (element: HTMLDivElement) => () => void) {
  const own = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => (own.current ? enter(own.current) : undefined), [enter])
  return useComposedRefs(own, given)
}

function growOutOfControl(dialog: HTMLElement) {
  openedCount++
  for (const other of document.querySelectorAll(LEAVING_DIALOGS)) other.remove()
  const control = pressedControl()
  const opening = canMove(dialog) ? dialog.animate(framesFrom(dialog, control), OPENING) : undefined
  return () => {
    opening?.cancel()
    shrinkInto(control, dialog)
  }
}

/** From the control to the place of the dialog. */
function framesFrom(dialog: HTMLElement, control: PressedControl | undefined): Frames {
  const start = control && startAt(placeOf(control), dialog.getBoundingClientRect())
  return [
    { transform: start ?? FROM_THE_MIDDLE, opacity: 0 },
    { opacity: 1, offset: 0.35 },
    { transform: 'none', opacity: 1 },
  ]
}

function startAt(from: DOMRect, to: DOMRect): string | undefined {
  if (!from.width || !to.width) return undefined
  const x = from.left + from.width / 2 - (to.left + to.width / 2)
  const y = from.top + from.height / 2 - (to.top + to.height / 2)
  const scale = [from.width / to.width, from.height / to.height].map((ratio) => Math.max(ratio, SMALLEST_SCALE))
  return `translate(${x}px, ${y}px) scale(${scale.join(', ')})`
}

function shrinkInto(control: PressedControl | undefined, dialog: HTMLElement) {
  if (!canMove(dialog)) return
  const look = { frames: framesFrom(dialog, control), scrolls: scrollsOf(dialog) }
  const openedBefore = openedCount
  onceGone(dialog, () => openedCount === openedBefore && showLeaving(dialog, look))
}

function showLeaving(dialog: HTMLElement, { frames: [start, visible, end], scrolls }: { frames: Frames; scrolls: number[] }) {
  const copy = leavingCopy(dialog)
  document.body.append(copy)
  scrollLike(scrolls, copy)
  animateAway(copy, [end, visible, start], CLOSING)
}

function fadeWhenGone(backdrop: HTMLElement) {
  return () =>
    onceGone(backdrop, () => {
      if (!canMove(backdrop)) return
      const copy = leavingCopy(backdrop)
      document.body.append(copy)
      animateAway(copy, [{ opacity: 1 }, { opacity: 0 }], { ...CLOSING, easing: 'ease-in' })
    })
}

/** In development React also calls a cleanup right after mounting, and then the
 *  element stays in the page. */
const onceGone = (element: HTMLElement, then: () => void) => queueMicrotask(() => !element.isConnected && then())

/** How far each part is scrolled, which a copy doesn't keep. */
const scrollsOf = (element: HTMLElement) => partsOf(element).map(({ scrollTop }) => scrollTop)

const partsOf = (element: HTMLElement) => [element, ...element.querySelectorAll('*')]

function scrollLike(scrolls: number[], copy: HTMLElement) {
  partsOf(copy).forEach((part, i) => {
    if (scrolls[i]) part.scrollTop = scrolls[i]
  })
}
