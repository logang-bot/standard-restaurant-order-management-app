import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, barForm, doubleClick, said } from '@/test/orderView'
import { button, click, reduceMotion, settle } from '@/test/renderApp'
import { actionsOf, customers, openMenu, openReservations, rowOf, TOMORROW } from '@/test/reservationsView'

const STATUS = '/api/reservations/1/status'
const UNDO = '/api/reservations/1/status/undo'
let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const status = () => rowOf(1).querySelector('[data-badge]')!.textContent
const alert = () => screen.queryByRole('alert')?.querySelector('p')?.textContent
const undoButton = () => screen.queryByRole('button', { name: /^Deshacer/ })

async function arrive() {
  click('Llegó: reserva de Carla')
  await settle()
}
async function choose(entry: string) {
  await openMenu(1)
  fireEvent.click(screen.getByRole('menuitem', { name: entry }))
  await settle()
}

describe('marking what happened', () => {
  it.each([
    ['Llegó', arrive, 'arrived'],
    ['No vino', () => choose('No vino'), 'no_show'],
    ['Cancelada', () => choose('Cancelar reserva'), 'cancelled'],
  ] as const)('saves %s without asking anything', async (text, mark, to) => {
    await openReservations(backend, reservation(1))
    await mark()
    expect(backend.writes).toEqual([{ method: 'POST', path: STATUS, body: { to } }])
    expect(status()).toBe(text)
    expect(said()).toEqual([`Reserva de Carla: ${text}`])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('counts a double click on Llegó as one, and starts no order', async () => {
    await openReservations(backend, reservation(1))
    await doubleClick(button('Llegó: reserva de Carla'), () => button('Empezar pedido: reserva de Carla'))
    expect(backend.writes).toHaveLength(1)
    expect(status()).toBe('Llegó')
    expect(screen.queryByRole('region', { name: 'Pedidos de hoy' })).not.toBeInTheDocument()
  })

  it('changes the row with the answer, not before it', async () => {
    await openReservations(backend, reservation(1))
    let answer: (response: Response) => void
    backend.answer('POST', STATUS, () => new Promise((resolve) => { answer = resolve }))
    await arrive()
    expect([status(), button('Llegó: reserva de Carla').getAttribute('aria-busy')]).toEqual(['Reservada', 'true'])
    await arrive()
    expect(backend.writes).toHaveLength(1)
    await act(async () => answer(json(200, backend.reservations.move(1, 'arrived'))))
    expect([status(), actionsOf(1)]).toEqual(['Llegó', ['Empezar pedido']])
  })

  it('stays on the day that the user went to before the answer', async () => {
    await openReservations(backend, reservation(1), reservation(2, { businessDay: TOMORROW, customerName: 'Rosa' }))
    let answer: (response: Response) => void
    backend.answer('POST', STATUS, () => new Promise((resolve) => { answer = resolve }))
    await arrive()
    click('Día siguiente')
    await settle()
    await act(async () => answer(json(200, backend.reservations.move(1, 'arrived'))))
    expect(customers()).toEqual(['Rosa'])
  })
})

describe('Deshacer', () => {
  it('brings the reservation back', async () => {
    await openReservations(backend, reservation(1))
    await choose('Cancelar reserva')
    click(/^Deshacer/)
    await settle()
    expect(backend.writes.at(-1)).toEqual({ method: 'POST', path: UNDO, body: { from: 'cancelled' } })
    expect(status()).toBe('Reservada')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('is offered for 5 seconds', async () => {
    await openReservations(backend, reservation(1))
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    await arrive()
    act(() => vi.advanceTimersByTime(4900))
    expect(undoButton()).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(200))
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('gives its place to a newer one', async () => {
    await openReservations(backend, reservation(1), reservation(2, { customerName: 'Rosa', startsAt: '2026-12-21T21:00' }))
    await arrive()
    click('Llegó: reserva de Rosa')
    await settle()
    expect(said()).toEqual(['Reserva de Rosa: Llegó'])
    expect(screen.getAllByRole('button', { name: /^Deshacer/ })).toHaveLength(1)
  })

  it('goes away when the reservation changes in another window', async () => {
    await openReservations(backend, reservation(1))
    await choose('No vino')
    backend.reservations.move(1, 'arrived')
    await announce('reservations.changed')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('says how many seconds are left with reduced motion', async () => {
    reduceMotion()
    await openReservations(backend, reservation(1))
    await arrive()
    expect(undoButton()).toHaveTextContent('Deshacer(5)')
    expect(document.querySelector('.animate-countdown')).not.toBeInTheDocument()
  })

  it.each([
    ['reservation_table_unavailable', { tables: [{ id: 4, name: 'Terraza', seats: 6 }] }, 'No se puede deshacer: Terraza ya no está libre.'],
    ['reservation_status_changed', undefined, 'La reserva de Carla ya había cambiado. Revise cómo está ahora.'],
    ['reservation_undo_expired', undefined, 'Ya pasó el tiempo para deshacerlo.'],
  ])('says why it was refused with %s, and is not offered again', async (code, data, text) => {
    await openReservations(backend, reservation(1))
    await choose('Cancelar reserva')
    backend.refuse('POST', UNDO, 409, code, data)
    click(/^Deshacer/)
    await settle()
    expect([alert(), status()]).toEqual([text, 'Cancelada'])
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('is offered again when no answer came', async () => {
    await openReservations(backend, reservation(1))
    await choose('Cancelar reserva')
    backend.unreachable('POST', UNDO)
    click(/^Deshacer/)
    await settle()
    expect(alert()).toBe('No se pudo deshacer. Revise cómo está la reserva de Carla.')
    expect(undoButton()).toBeInTheDocument()
  })
})

describe('a change that is refused', () => {
  it('says that the table of a late arrival was given away', async () => {
    await openReservations(backend, reservation(1, { status: 'no_show' }))
    backend.refuse('POST', STATUS, 409, 'reservation_table_unavailable', { tables: [{ id: 4, name: 'Terraza', seats: 6 }] })
    await arrive()
    expect(alert()).toBe('No se puede marcar la llegada: Terraza ya no está libre. Tome otra reserva con otra mesa.')
    expect(status()).toBe('No vino')
  })

  it('shows how the reservation is now when it had changed', async () => {
    await openReservations(backend, reservation(1))
    backend.reservations.move(1, 'cancelled')
    backend.refuse('POST', STATUS, 409, 'reservation_status_changed')
    await arrive()
    expect([alert(), status()]).toEqual(['La reserva de Carla ya había cambiado. Revise cómo está ahora.', 'Cancelada'])
  })

  it('says that it may have been saved when no answer came', async () => {
    await openReservations(backend, reservation(1))
    backend.unreachable('POST', STATUS)
    await arrive()
    expect(alert()).toBe('No se pudo marcar la reserva de Carla como «Llegó». Revise cómo está e intente de nuevo.')
    expect(button('Llegó: reserva de Carla')).toHaveAttribute('aria-busy', 'false')
  })

  it('only asks who is working when nobody is', async () => {
    await openReservations(backend, reservation(1))
    backend.refuse('POST', STATUS, 403, 'session_required')
    await arrive()
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('¿Quién está atendiendo?'))
    expect(alert()).toBeUndefined()
  })
})

describe('after leaving Reservas', () => {
  it('says it without offering to undo it', async () => {
    await openReservations(backend, reservation(1))
    let answer: (response: Response) => void
    backend.answer('POST', STATUS, () => new Promise((resolve) => { answer = resolve }))
    await arrive()
    click('Volver a pedidos')
    await act(async () => answer(json(200, backend.reservations.move(1, 'arrived'))))
    expect(said()).toContain('Reserva de Carla: Llegó')
    expect(barForm()).toBeInTheDocument()
  })
})
