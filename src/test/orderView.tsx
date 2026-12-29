import { act, fireEvent, screen, within } from '@testing-library/react'
import { counterMenu, sampleAccess, type FakeBackend } from './fakeBackend'
import { FakeSocket } from './fakeSocket'
import { inFront, settle, startApp } from './renderApp'

/** The app with *Ana*, a receptionist, at the counter. */
export async function openCounter(backend: FakeBackend) {
  backend.access = sampleAccess()
  backend.menu = counterMenu()
  await startApp(backend)
  await chooseUser(/^Ana/)
}

/** Answers *¿Quién está atendiendo?* */
export async function chooseUser(name: RegExp) {
  fireEvent.click(inFront().getByRole('button', { name }))
  await settle()
}

let seq = 0
/** Another window changed something. */
export async function announce(type: string) {
  act(() => FakeSocket.latest().receive({ seq: ++seq, type }))
  await settle()
}

// Also behind an open dialog, which hides the rest from screen readers.
const hidden = true
export const pills = () => within(screen.getByRole('group', { name: 'Categorías del menú', hidden }))
export const pillNames = () =>
  pills().getAllByRole('button', { hidden }).map((pill) => pill.querySelector('[data-name]')!.textContent)
export const selectedPill = () =>
  pills().queryByRole('button', { pressed: true, hidden })?.querySelector('[data-name]')?.textContent
export const search = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Buscar producto', hidden })

/** Every tile, or none when something else is shown in their place. */
export const tiles = () => {
  const list = screen.queryByRole('list', { name: 'Productos', hidden })
  return list ? within(list).queryAllByRole('button', { hidden }) : []
}
/** The names on the tiles, in order. */
export const dishes = () => tiles().map((tile) => tile.querySelector('[data-name]')!.textContent)
export const tile = (name: string) => {
  const found = tiles().find((t) => t.querySelector('[data-name]')!.textContent === name)
  if (!found) throw new Error(`no tile for ${name}`)
  return found
}
/** Taps each dish in turn. */
export const tap = (...names: string[]) => names.forEach((name) => fireEvent.click(tile(name)))
/** Click number `detail` of a series, as a mouse makes it. */
function mouseClick(element: HTMLElement, detail: number) {
  fireEvent.mouseDown(element, { detail })
  fireEvent.mouseUp(element, { detail })
  fireEvent.click(element, { detail })
}
/** Double-clicks an element. The first click can put another one under the
 *  pointer: `under` finds what gets the second, once the answers arrived. */
export async function doubleClick(element: HTMLElement, under = () => element) {
  mouseClick(element, 1)
  await settle()
  mouseClick(under(), 2)
  await settle()
}
/** Taps a place of the screen: `element` is what is there now. */
export function tapAt(place: { x: number; y: number }, element: HTMLElement) {
  const at = { clientX: place.x, clientY: place.y, button: 0 }
  fireEvent.pointerDown(element, at)
  fireEvent.mouseDown(element, { ...at, detail: 1 })
  fireEvent.pointerUp(element, at)
  fireEvent.mouseUp(element, { ...at, detail: 1 })
  fireEvent.click(element, { ...at, detail: 1 })
}
export const openPill = (name: string) =>
  fireEvent.click(pills().getByRole('button', { name: new RegExp(`^${name}`) }))

export const barForm = () => screen.getByRole('form', { name: /^(Pedido nuevo|Editando)/, hidden })
/** Whether the order is in view, and in reach of the keyboard. */
export const isBarInView = () => barForm().closest('[inert], [hidden]') === null
export const bar = () => within(barForm())
/** The lines of the bar, each as its text: `2× Silpancho`. */
export const barLines = () => bar().queryAllByRole('listitem', { hidden }).map((li) => li.querySelector('[data-line]')!.textContent)
export const lineOf = (name: string) => {
  const found = bar().getAllByRole('listitem', { hidden }).find((li) => li.textContent!.includes(name))
  if (!found) throw new Error(`no line for ${name}`)
  return within(found)
}
export const customer = () => bar().getByLabelText<HTMLInputElement>('Cliente')
export const nameCustomer = (name: string) => fireEvent.change(customer(), { target: { value: name } })
export const saveButton = () => bar().getByRole<HTMLButtonElement>('button', { name: /^(Registra|Guarda)/, hidden })
export async function register() {
  fireEvent.click(saveButton())
  await settle()
}

export const today = () => within(screen.getByRole('region', { name: 'Pedidos de hoy', hidden }))
/** Each card's number, in order. */
export const cardNumbers = () =>
  today().queryAllByRole('article', { hidden }).map((card) => card.querySelector('[data-number]')!.textContent)
export const card = (number: number) => {
  const found = today().getAllByRole('article', { hidden }).find((c) => c.querySelector('[data-number]')!.textContent === `#${number}`)
  if (!found) throw new Error(`no card #${number}`)
  return found
}
export const inCard = (number: number) => within(card(number))
/** Whether a card is marked, so the eye finds it. */
export const highlighted = () =>
  today().queryAllByRole('article', { hidden }).filter((c) => c.className.includes('animate-locate')).map((c) => c.querySelector('[data-number]')!.textContent)

/** The messages for screen readers. */
export const said = () => screen.queryAllByRole('status', { hidden: true }).map((s) => s.textContent).filter(Boolean)
