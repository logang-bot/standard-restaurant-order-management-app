import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, vi } from 'vitest'
import App from '@/App'
import type { FakeBackend } from './fakeBackend'
import { FakeSocket } from './fakeSocket'

const info = { kind: 'ready', baseUrl: 'http://127.0.0.1:4000', token: 'secret' } as const
const createSocket = (url: string) => new FakeSocket(url)

/** The whole app, connected to `backend` and with its data loaded. */
export async function renderApp(backend: FakeBackend) {
  render(<App info={info} createSocket={createSocket} />)
  act(() => FakeSocket.latest().open())
  await waitFor(() => expect(backend.calls.some((c) => c.path === '/api/menu')).toBe(true))
  await settle()
}

/** Lets pending answers arrive. */
export const settle = () => act(async () => {})

export const button = (name: string | RegExp) => screen.getByRole('button', { name })
export const click = (name: string | RegExp) => fireEvent.click(button(name))
export const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

/** Opens Administrar, which asks the backend first. */
export async function openManage() {
  click('Administrar')
  await settle()
}

/** Types on the keyboard, digits or key names, and lets the answer arrive. */
export async function press(...keys: string[]) {
  for (const key of keys.flatMap((k) => (/^\d+$/.test(k) ? [...k] : [k]))) {
    fireEvent.keyDown(document.activeElement ?? document.body, { key })
  }
  await settle()
}

export const nav = () => screen.getByRole('navigation', { name: 'Administrar' })
export const goTo = (section: string) =>
  fireEvent.click(within(nav()).getByRole('button', { name: section }))

/** The table's rows without the header. */
export const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
export const row = (text: string) => {
  const found = rows().find((r) => within(r).queryByText(text))
  if (!found) throw new Error(`no row with ${text}`)
  return within(found)
}

/** Gives table rows a place on screen, 50px each, which jsdom doesn't.
 *  Returns the undo. */
export function layOutRows() {
  const original = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const tr = this.closest('tbody tr')
    if (!tr) return new DOMRect(0, 0, 0, 0)
    const index = [...tr.parentElement!.children].indexOf(tr)
    return new DOMRect(0, index * 50, 800, 50)
  }
  return () => {
    Element.prototype.getBoundingClientRect = original
  }
}

/** Moves the row called `name` with the keyboard: `steps` down, or up when
 *  negative, then `end`. */
export async function moveWithKeys(name: string, steps: number, end = 'Space') {
  const handle = button(`Mover ${name}`)
  handle.focus()
  const press = async (code: string) => {
    fireEvent.keyDown(document.activeElement ?? handle, { code, key: code === 'Space' ? ' ' : code })
    // dnd-kit starts listening, measures and moves in later tasks.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  }
  await press('Space')
  for (let i = 0; i < Math.abs(steps); i++) await press(steps > 0 ? 'ArrowDown' : 'ArrowUp')
  await press(end)
}

/** Turns on the system's reduce-motion setting, so a right PIN opens at once. */
export const reduceMotion = () => vi.stubGlobal('matchMedia', () => ({ matches: true }))

/** The dialog in front. */
export const front = () => screen.getAllByRole('dialog').at(-1)!
export const inFront = () => within(front())
