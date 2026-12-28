import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, NOBODY } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, openCounter } from '@/test/orderView'
import { startApp } from '@/test/renderApp'
import { TOMORROW } from '@/test/reservationsView'

let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const button = () => screen.queryByRole('button', { name: /^Reservas/ })
const five = () => [
  reservation(1, { status: 'arrived' }),
  reservation(2, { status: 'arrived' }),
  reservation(3, { status: 'cancelled' }),
  reservation(4),
  reservation(5),
]

describe('Reservas in the header', () => {
  it('says how many of today are still expected, also for a screen reader', async () => {
    backend.reservations.all = [...five(), reservation(6, { businessDay: TOMORROW })]
    await openCounter(backend)
    expect(button()).toHaveTextContent('Reservas2')
    expect(button()).toHaveAccessibleName('Reservas: 2 por llegar hoy')
  })

  it('has no number when nobody is expected', async () => {
    backend.reservations.all = five().slice(0, 3)
    await openCounter(backend)
    expect(button()).toHaveAccessibleName('Reservas')
    expect(button()).toHaveTextContent(/^Reservas$/)
  })

  it('has no number when they can not be loaded', async () => {
    backend.reservations.all = five()
    backend.unreachable('GET', '/api/reservations')
    await openCounter(backend)
    expect(button()).toHaveTextContent(/^Reservas$/)
  })

  it('follows what happens in another window and the business day', async () => {
    backend.reservations.all = [...five(), reservation(6, { businessDay: TOMORROW })]
    await openCounter(backend)
    backend.reservations.move(4, 'arrived')
    await announce('reservations.changed')
    expect(button()).toHaveTextContent('Reservas1')
    backend.reservations.move(5, 'arrived')
    backend.reservations.today = TOMORROW
    await announce('business_day.changed')
    expect(button()).toHaveTextContent('Reservas1')
  })

  it('is not there during the setup', async () => {
    backend.access = NOBODY
    await startApp(backend)
    await act(async () => {})
    expect(button()).not.toBeInTheDocument()
  })
})
