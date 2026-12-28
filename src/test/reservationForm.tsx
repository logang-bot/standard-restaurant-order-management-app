import { fireEvent, screen, within } from '@testing-library/react'
import type { Reservation } from '@/lib/reservations'
import type { FakeBackend } from './fakeBackend'
import { reservation } from './fakeReservations'
import { click, front, settle } from './renderApp'
import { openMenu, openReservations } from './reservationsView'

/** Opens *Nueva reserva* on today, which has those reservations. */
export async function openNew(backend: FakeBackend, ...all: Reservation[]) {
  await openReservations(backend, ...all)
  click('Nueva reserva')
  await settle()
}

/** Opens the form of *Carla*'s, from its **⋯**. */
export async function openChange(backend: FakeBackend, changes: Partial<Reservation> = {}) {
  await openReservations(backend, reservation(1, changes))
  await openMenu(1)
  fireEvent.click(screen.getByRole('menuitem', { name: 'Cambiar' }))
  await settle()
}

export const inForm = () => within(front())
export const field = (label: string) => inForm().getByLabelText<HTMLInputElement>(new RegExp(`^${label}`))

const LABELS = { name: 'Nombre del cliente', phone: 'Teléfono', time: 'Hora', people: 'Personas', note: 'Nota' }
export function fill(values: Partial<Record<keyof typeof LABELS, string>>) {
  for (const [key, value] of Object.entries(values)) {
    fireEvent.change(field(LABELS[key as keyof typeof LABELS]), { target: { value } })
  }
}

/** Presses the button that saves. */
export async function save() {
  fireEvent.click(inForm().getByRole('button', { name: /^(Reservar|Guardar cambios)$/ }))
  await settle()
}

const box = (name: string) => inForm().getByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name},`) })
export const toggleTable = (name: string) => fireEvent.click(box(name))
export const chosenTables = () =>
  inForm()
    .queryAllByRole<HTMLInputElement>('checkbox')
    .filter((input) => input.checked)
    .map((input) => input.nextElementSibling!.textContent)

/** What the form says about its tables, in amber. */
export const warnings = () => [...front().querySelectorAll('fieldset [role="status"] .bg-warning-soft')].map((p) => p.textContent)
