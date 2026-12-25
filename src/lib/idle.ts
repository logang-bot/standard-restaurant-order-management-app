/** What counts as using the app. Moving the mouse alone doesn't: a bumped
 *  table would keep Administrar open. */
const USE = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
/** Not use, but signs that the laptop may have just woken up. */
const WAKE = ['pointermove', 'focus'] as const

const CHECK_MS = 1000

/**
 * Calls `onIdle` once, after `ms` without use. Returns a function that stops
 * watching.
 *
 * Compares clock times instead of using one long timer, because timers stop
 * while the laptop sleeps. The comparison also runs before an event counts as
 * use, so the first click after waking up locks and does nothing else.
 */
export function watchIdle(
  ms: number,
  onIdle: () => void,
  now: () => number = Date.now,
): () => void {
  let last = now()
  let fired = false

  /** Whether this call found that the time is over. */
  function expired(): boolean {
    if (fired) return false
    const time = now()
    // The clock was set back.
    if (time < last) last = time
    if (time - last < ms) return false
    fired = true
    onIdle()
    return true
  }

  function use(event: Event) {
    if (!expired()) {
      last = now()
      return
    }
    event.stopImmediatePropagation()
    if (event.type === 'keydown' || event.type === 'pointerdown') event.preventDefault()
  }

  const check = () => void expired()
  const timer = setInterval(check, CHECK_MS)
  for (const type of USE) window.addEventListener(type, use, { capture: true, passive: false })
  for (const type of WAKE) window.addEventListener(type, check, { capture: true })
  return () => {
    clearInterval(timer)
    for (const type of USE) window.removeEventListener(type, use, { capture: true })
    for (const type of WAKE) window.removeEventListener(type, check, { capture: true })
  }
}
