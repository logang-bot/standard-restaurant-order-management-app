import { useEffectEvent, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { es } from '@/strings/es'

/** Everything a key, a click or a scroll can send. */
const EVENTS = [
  'keydown', 'keypress', 'keyup',
  'pointerdown', 'pointerup', 'pointercancel',
  'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu',
  'touchstart', 'touchmove', 'touchend', 'wheel',
] as const
const OPTIONS = { capture: true, passive: false } as const

function swallow(event: Event) {
  event.stopImmediatePropagation()
  // Also keeps the focus where it was.
  event.preventDefault()
}

/** Swallows a key that is held down until it is let go: its repeats would
 *  reach what was just shown. */
function ignoreWhileHeld(code: string) {
  function onDown(event: KeyboardEvent) {
    if (event.code === code) swallow(event)
  }
  function stop() {
    window.removeEventListener('keydown', onDown, OPTIONS)
    window.removeEventListener('keyup', stop, OPTIONS)
    window.removeEventListener('blur', stop)
  }
  window.addEventListener('keydown', onDown, OPTIONS)
  window.addEventListener('keyup', stop, OPTIONS)
  // Let go somewhere else.
  window.addEventListener('blur', stop)
}

/**
 * Covers the whole window, dialogs included, until someone uses it. It
 * protects nothing.
 *
 * What shows the screen again must do nothing else, so every event stops at the
 * window, before a dialog or a button can see it. For a click, the cover also
 * stays until the end: without it, the rest of the click would land on what is
 * under the pointer.
 */
export function HiddenScreen({ onShow }: { onShow: () => void }) {
  const show = useEffectEvent(onShow)

  // Before the browser can deliver anything else.
  useLayoutEffect(() => {
    // The screen can be hidden by the start of a click, the first after the
    // laptop slept. The end of that one doesn't count.
    let pressed = false
    function listen(event: Event) {
      swallow(event)
      switch (event.type) {
        case 'pointerdown':
          pressed = true
          break
        case 'click':
        case 'auxclick':
          if (pressed) show()
          break
        case 'keydown':
          ignoreWhileHeld((event as KeyboardEvent).code)
          show()
          break
        case 'wheel':
        case 'pointercancel': // A finger that scrolls never becomes a click.
          show()
      }
    }
    for (const type of EVENTS) window.addEventListener(type, listen, OPTIONS)
    return () => {
      for (const type of EVENTS) window.removeEventListener(type, listen, OPTIONS)
    }
  }, [])

  return createPortal(
    <div
      role="alert"
      // An open dialog turns pointer events off for the rest of the page.
      className="pointer-events-auto fixed inset-0 z-60 flex flex-col items-center justify-center gap-3 bg-background p-8 text-center"
    >
      <p className="text-2xl font-medium">{es.access.hiddenTitle}</p>
      <p className="text-muted-foreground">{es.access.hiddenHint}</p>
    </div>,
    document.body,
  )
}
