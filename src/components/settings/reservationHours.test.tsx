import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { hours } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { click, front, goTo, inFront, openManage, renderApp, settle, type } from '@/test/renderApp'

const PATH = '/api/reservations/settings'
let backend: FakeBackend
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), toFake: ['Date'] })
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Ajustes')
  await settle()
}
const form = () => within(screen.getByRole('form', { name: 'Horario de reservas' }))
const shift = (name: string) => within(form().getByRole('group', { name }))
const times = (name: string) => shift(name).queryAllByRole<HTMLInputElement>('textbox').map((field) => field.value)
const typeIn = (name: string, label: string, value: string) =>
  fireEvent.change(shift(name).getByLabelText(label), { target: { value } })
const toggle = (name: string) => fireEvent.click(shift(name).getByRole('switch'))
async function save() {
  fireEvent.click(form().getByRole('button', { name: 'Guardar' }))
  await settle()
}
const toast = () => screen.getAllByRole('status').map((status) => status.textContent).join('')

describe('Horario de reservas in Ajustes', () => {
  it('has the usual hours, and saves both with one request', async () => {
    await open()
    expect([times('Almuerzo'), times('Cena')]).toEqual([['11:00', '16:00'], ['18:00', '23:00']])
    typeIn('Almuerzo', 'Hasta', '17')
    await save()
    expect(backend.writes).toEqual([
      { method: 'PUT', path: PATH, body: { hours: hours({ lunch: ['11:00', '17:00'] }), confirmed: 0 } },
    ])
    expect(times('Almuerzo')).toEqual(['11:00', '17:00'])
    expect(toast()).toBe('Horario de reservas guardado')
  })

  it('keeps the times of a shift that is turned off and on again', async () => {
    backend.reservations.usual = hours({ dinner: ['19:00', '01:00'] })
    await open()
    toggle('Cena')
    await save()
    expect(backend.reservations.usual.dinner).toEqual({ open: false, starts: '19:00', ends: '01:00' })
    toggle('Cena')
    expect(times('Cena')).toEqual(['19:00', '01:00'])
    await save()
    expect(backend.reservations.usual).toEqual(hours({ dinner: ['19:00', '01:00'] }))
  })

  it('says a wrong time at its field', async () => {
    await open()
    typeIn('Almuerzo', 'Hasta', '19')
    await save()
    expect(shift('Almuerzo').getByLabelText('Hasta')).toHaveAccessibleDescription(
      'El almuerzo tiene que terminar antes de que empiece la cena.',
    )
    expect(backend.writes).toEqual([])
  })

  it('says how many are left out and the first day, and saves once confirmed', async () => {
    await open()
    typeIn('Almuerzo', 'Hasta', '15')
    backend.refuse('PUT', PATH, 409, 'hours_leave_reservations_out', { count: 4, day: '2026-12-26' })
    await save()
    expect(front()).toHaveTextContent(/4 reservas quedan fuera.*La primera es del sáb 26 dic\./)
    backend.accept('PUT', PATH)
    fireEvent.click(inFront().getByRole('button', { name: 'Guardar igual' }))
    await settle()
    expect(backend.writes.map(({ body }) => (body as { confirmed: number }).confirmed)).toEqual([0, 4])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps asking when the second click of a double click lands outside', async () => {
    await open()
    typeIn('Almuerzo', 'Hasta', '15')
    backend.refuse('PUT', PATH, 409, 'hours_leave_reservations_out', { count: 4, day: '2026-12-26' })
    await save()
    await userEvent.setup({ pointerEventsCheck: 0 }).click(document.querySelector('[data-slot="dialog-overlay"]')!)
    expect(screen.getByRole('dialog')).toHaveTextContent('4 reservas quedan fuera')
  })

  it('leaves other settings that are not saved yet', async () => {
    await open()
    type('Nombre del restaurante', 'Otro nombre')
    typeIn('Cena', 'Hasta', '22')
    await save()
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Otro nombre')
    expect(backend.restaurant.name).toBe('Pensión Doña Rosa')
  })

  it('follows another window, except for what is being typed', async () => {
    await open()
    typeIn('Cena', 'Hasta', '2')
    backend.reservations.usual = hours({ lunch: ['12:00', '15:00'], dinner: ['19:00', '23:00'] })
    await announce('reservations.changed')
    expect([times('Almuerzo'), times('Cena')]).toEqual([['12:00', '15:00'], ['19:00', '2']])
  })

  it('asks for the PIN when Administrar was locked', async () => {
    await open()
    typeIn('Cena', 'Hasta', '22')
    backend.refuse('PUT', PATH, 403, 'manage_locked')
    await save()
    await waitFor(() => expect(inFront().getByRole('heading', { name: 'PIN de encargado' })).toBeInTheDocument())
  })

  it('offers to try again when it can not be loaded', async () => {
    backend.unreachable('GET', PATH)
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el horario de reservas.')
    backend.accept('GET', PATH)
    click('Reintentar')
    await waitFor(() => expect(times('Cena')).toEqual(['18:00', '23:00']))
  })
})
