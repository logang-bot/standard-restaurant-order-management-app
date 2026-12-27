/**
 * Where the backend is and how to authenticate. The desktop app injects
 * `window.__BACKEND__` before the page loads; in a normal browser against the
 * dev server, the values come from VITE_BACKEND_URL / VITE_BACKEND_TOKEN.
 */

export type BackendInfo =
  | { kind: 'ready'; baseUrl: string; token: string }
  | { kind: 'startupError'; code: string }

interface InjectedBackend {
  baseUrl?: string
  token?: string
  startupError?: string
}

declare global {
  interface Window {
    __BACKEND__?: InjectedBackend
  }
}

interface Env {
  VITE_BACKEND_URL?: string
  VITE_BACKEND_TOKEN?: string
}

/** The system's own dialogs only exist in the desktop app. */
export const isDesktopApp = () => '__TAURI_INTERNALS__' in window

export function readBackendInfo(
  injected: InjectedBackend | undefined = window.__BACKEND__,
  env: Env = import.meta.env,
): BackendInfo {
  if (injected?.startupError) return { kind: 'startupError', code: injected.startupError }
  if (injected?.baseUrl && injected.token) {
    return { kind: 'ready', baseUrl: injected.baseUrl, token: injected.token }
  }
  if (env.VITE_BACKEND_URL && env.VITE_BACKEND_TOKEN) {
    return { kind: 'ready', baseUrl: env.VITE_BACKEND_URL, token: env.VITE_BACKEND_TOKEN }
  }
  return { kind: 'startupError', code: 'server_failed' }
}

/** WebSocket URL of the event channel (the token goes in the query string). */
export function eventsUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/^http/, 'ws')}/api/events?token=${encodeURIComponent(token)}`
}
