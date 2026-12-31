import { act, fireEvent, screen } from '@testing-library/react'
import { json, type FakeBackend } from './fakeBackend'
import { settle } from './renderApp'

export const EXPORT = '/api/sales/export'
const hidden = true

type DesktopWindow = { __TAURI_INTERNALS__?: unknown }
/** With the system's dialogs. Gives how to leave it as it was. */
export function asDesktopApp() {
  ;(window as DesktopWindow).__TAURI_INTERNALS__ = {}
  return () => delete (window as DesktopWindow).__TAURI_INTERNALS__
}

/** Whatever it says now. */
export const exportButton = () => screen.queryByRole('button', { name: /^(Exportar a Excel|Generando archivo…)$/, hidden })

export async function exportSales() {
  fireEvent.click(exportButton()!)
  await settle()
}

/** What it says of a file that was made. */
export const said = () =>
  screen.queryAllByRole('status', { hidden }).map((status) => status.textContent!).find((text) => text.startsWith('Archivo')) ?? ''

/** What was asked of the backend, in order. */
export const sentExports = (backend: FakeBackend) =>
  backend.calls.filter(({ path }) => path === EXPORT).map(({ body }) => body as { from: string; to: string; path: string })

/** Answers later: gives how to. */
export function hold<T>(set: (answer: Promise<T>) => void) {
  let give: (value: T) => void
  set(new Promise((resolve) => (give = resolve)))
  return async (value: T) => {
    await act(async () => give(value))
    await settle()
  }
}

/** Holds the next export. Gives how to finish it. */
export function holdExport(backend: FakeBackend) {
  const finish = hold<Response>((answer) => backend.answer('POST', EXPORT, () => answer))
  return (file: string) => finish(json(201, { file }))
}
