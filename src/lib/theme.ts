/**
 * The light or dark look, chosen in the header. It belongs to this laptop's
 * screen, not to the restaurant's data, so it is kept in the webview's storage:
 * it works even when the backend didn't start, and a restore doesn't change it.
 */
export type Theme = 'light' | 'dark'

const KEY = 'pedidos.theme'

export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function show(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

/** Shows the remembered theme. Light when there is none or it can't be read. */
export function applySavedTheme() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    // No storage: light.
  }
  show(saved === 'dark' ? 'dark' : 'light')
}

export function setTheme(theme: Theme) {
  show(theme)
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // No storage: the choice lasts until the app closes.
  }
}
