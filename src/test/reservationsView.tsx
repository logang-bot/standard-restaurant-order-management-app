import { screen, within } from '@testing-library/react'
import type { Reservation } from '@/lib/reservations'
import type { FakeBackend } from './fakeBackend'
import { reservation } from './fakeReservations'
import { openCounter } from './orderView'
import { click, settle } from './renderApp'

export const TOMORROW = '2026-12-22'
export const YESTERDAY = '2026-12-20'

/** *Reservas*, with *Ana* working and those reservations. */
export async function openReservations(backend: FakeBackend, ...all: Reservation[]) {
  backend.reservations.all = all
  await openCounter(backend)
  click(/^Reservas/)
  await settle()
}

/** For lunch, at 13:00. */
export const lunch = (id: number, changes: Partial<Reservation> = {}): Reservation => {
  const businessDay = changes.businessDay ?? '2026-12-21'
  return reservation(id, { shift: 'lunch', startsAt: `${businessDay}T13:00`, ...changes })
}

// Also behind an open dialog, which hides the rest from screen readers.
const hidden = true
export const heading = () => screen.getByRole('heading', { level: 2, hidden })
/** What is below the heading. */
export const summary = () => heading().nextElementSibling?.textContent
export const group = (name: 'Almuerzo' | 'Cena') => screen.getByRole('region', { name, hidden })
export const inGroup = (name: 'Almuerzo' | 'Cena') => within(group(name))
export const rowOf = (id: number) => {
  const found = document.getElementById(`reservation-${id}`)
  if (!found) throw new Error(`no reservation ${id}`)
  return found
}
export const inRow = (id: number) => within(rowOf(id))
export const customers = () =>
  [...document.querySelectorAll('[id^="reservation-"] td:nth-child(2) p:first-child')].map((name) => name.textContent)
/** The buttons of a row, by their text. */
export const actionsOf = (id: number) => inRow(id).queryAllByRole('button', { hidden }).map((button) => button.textContent || '⋯')
/** The entries of the open **⋯**. */
export const entries = () => screen.queryAllByRole('menuitem').map((entry) => entry.textContent)
export async function openMenu(id: number) {
  inRow(id).getByRole('button', { name: /^Más opciones/ }).click()
  await settle()
}
