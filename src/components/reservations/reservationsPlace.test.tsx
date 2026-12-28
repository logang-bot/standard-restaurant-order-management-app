import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { barLines, customer, nameCustomer, openCounter, tap } from '@/test/orderView'
import { askManage, click, enterPin, front, goTo, nav, press, reduceMotion, settle } from '@/test/renderApp'
import { heading, openReservations } from '@/test/reservationsView'

let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  reduceMotion()
})
afterEach(() => vi.unstubAllGlobals())

const openedSection = () => within(nav()).getAllByRole('button').find((b) => b.getAttribute('aria-current') === 'page')?.textContent
const pinPad = () => screen.queryByRole('heading', { name: 'PIN de encargado' })

describe('where Reservas is', () => {
  it('takes the place of the order view and gives it back, without a PIN', async () => {
    await openReservations(backend, reservation(1))
    expect(heading()).toHaveTextContent('Reservas')
    expect(screen.queryByRole('region', { name: 'Pedidos de hoy' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Reservas/ })).toHaveAttribute('aria-current', 'page')
    click('Volver a pedidos')
    expect(screen.getByRole('region', { name: 'Pedidos de hoy' })).toBeInTheDocument()
    expect(pinPad()).not.toBeInTheDocument()
  })

  it('closes Administrar, which asks for the PIN the next time', async () => {
    await openCounter(backend)
    await askManage()
    await enterPin()
    click(/^Reservas/)
    await settle()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(heading()).toHaveTextContent('Reservas')
    await askManage()
    expect(pinPad()).toBeInTheDocument()
  })

  it('is closed by Administrar, and Volver a pedidos goes to the orders', async () => {
    await openReservations(backend)
    await askManage()
    await enterPin()
    expect(openedSection()).toBe('Productos')
    click('Volver a pedidos')
    expect(screen.getByRole('region', { name: 'Pedidos de hoy' })).toBeInTheDocument()
  })

  it('stays when the PIN pad is left', async () => {
    await openReservations(backend)
    await askManage()
    await press('Escape')
    await waitFor(() => expect(pinPad()).not.toBeInTheDocument())
    expect(heading()).toHaveTextContent('Reservas')
  })

  it('opens Mesas when there are no tables, whichever section was open before', async () => {
    backend.reservations.tables = []
    await openCounter(backend)
    await askManage()
    await enterPin()
    goTo('Empleados')
    click(/^Reservas/)
    await settle()
    click('Agregar mesas')
    await settle()
    expect(within(front()).getByRole('heading', { name: 'PIN de encargado' })).toBeInTheDocument()
    await enterPin()
    expect(openedSection()).toBe('Mesas')
  })

  it('leaves a half-made order as it was', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Silpancho')
    nameCustomer('Rosa')
    click(/^Reservas/)
    await settle()
    click('Volver a pedidos')
    expect([customer().value, barLines()]).toEqual(['Rosa', ['2× Silpancho']])
  })

  it('opens on today each time', async () => {
    await openReservations(backend)
    fireEvent.click(screen.getByRole('button', { name: 'Día siguiente' }))
    await settle()
    click('Volver a pedidos')
    click(/^Reservas/)
    await settle()
    expect(screen.getByRole('button', { name: 'Hoy' })).toBeDisabled()
  })
})
