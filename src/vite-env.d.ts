/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend URL when the UI runs in a browser against the dev server. */
  readonly VITE_BACKEND_URL?: string
  /** Access token for the dev server. */
  readonly VITE_BACKEND_TOKEN?: string
}
