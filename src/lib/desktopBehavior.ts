/**
 * Makes the webview behave like a desktop app: no browser menu outside text
 * fields, and the browser's own shortcuts do nothing. Events are never stopped,
 * only their default action, so the app can give one of these keys a meaning.
 */

/** With Ctrl: find, print, save, source, open, downloads, history and zoom.
 *  `_` and `*` are Shift with the zoom keys on some keyboards. */
const BLOCKED_WITH_CTRL = new Set([...'fgpsuojh+-=0_*'])
const BLOCKED_ALONE = new Set(['f3', 'f7'])

/** `allowReload` keeps F5 and Ctrl+R, for development. Returns the undo. */
export function installDesktopBehavior({ allowReload }: { allowReload: boolean }): () => void {
  function onContextMenu(event: MouseEvent) {
    const inField = event.target instanceof Element && event.target.closest('input, textarea')
    if (!inField) event.preventDefault()
  }

  function onKeyDown(event: KeyboardEvent) {
    const key = event.key.toLowerCase()
    // Ctrl+Alt is how AltGr characters arrive on Windows.
    const ctrl = event.ctrlKey && !event.altKey
    const reload = key === 'f5' || (ctrl && key === 'r')
    if (
      BLOCKED_ALONE.has(key) ||
      (ctrl && BLOCKED_WITH_CTRL.has(key)) ||
      (reload && !allowReload)
    ) {
      event.preventDefault()
    }
  }

  function onWheel(event: WheelEvent) {
    if (event.ctrlKey) event.preventDefault()
  }

  document.addEventListener('contextmenu', onContextMenu)
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('wheel', onWheel, { passive: false })
  return () => {
    document.removeEventListener('contextmenu', onContextMenu)
    document.removeEventListener('keydown', onKeyDown, true)
    document.removeEventListener('wheel', onWheel)
  }
}
