import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { bar, barForm, barLines, customer, inCard, nameCustomer, openCounter, register, tap } from '@/test/orderView'
import { click, settle } from '@/test/renderApp'
import { openReservations } from '@/test/reservationsView'

let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const carla = () => reservation(1, { status: 'arrived' })
async function start() {
  click(/^Reservas/)
  await settle()
  click('Empezar pedido: reserva de Carla')
  await settle()
}
const isWaiting = () => bar().queryByText(/Hay otro pedido sin terminar/) !== null

describe('Empezar pedido', () => {
  it('opens a new order with the name, for here, and sends nothing', async () => {
    await openReservations(backend, carla())
    click('Empezar pedido: reserva de Carla')
    await settle()
    expect([customer().value, barLines()]).toEqual(['Carla', []])
    expect(bar().getByRole('radio', { name: 'Para comer aquí' })).toBeChecked()
    expect(backend.writes).toEqual([])
    tap('Silpancho')
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(isWaiting()).toBe(false)
  })

  it('sets a half-made order aside, which comes back once this one is registered', async () => {
    backend.reservations.all = [carla()]
    await openCounter(backend)
    tap('Silpancho', 'Silpancho')
    nameCustomer('Rosa')
    await start()
    expect([customer().value, isWaiting()]).toEqual(['Carla', true])
    tap('Api')
    await register()
    expect([customer().value, barLines()]).toEqual(['Rosa', ['2× Silpancho']])
  })

  it('brings it back also when this one is emptied', async () => {
    backend.reservations.all = [carla()]
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('Rosa')
    await start()
    fireEvent.click(bar().getByRole('button', { name: 'Vaciar' }))
    await settle()
    expect([customer().value, barLines()]).toEqual(['Rosa', ['1× Silpancho']])
  })

  it('sets the changes to an order aside', async () => {
    backend.reservations.all = [carla()]
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    fireEvent.click(inCard(7).getByRole('button', { name: /^Editar/ }))
    await settle()
    await start()
    expect(customer().value).toBe('Carla')
    tap('Api')
    await register()
    expect(barForm()).toHaveAccessibleName(/^Editando/)
  })

  it('does not touch an order that is being saved at that moment', async () => {
    backend.reservations.all = [carla()]
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('Rosa')
    let answer: (response: Response) => void
    backend.answer('POST', '/api/orders', () => new Promise((resolve) => { answer = resolve }))
    await register()
    await start()
    await act(async () => answer(json(201, sampleOrder(1, { customerName: 'Rosa' }))))
    expect([customer().value, isWaiting()]).toEqual(['Carla', false])
    expect(backend.writes).toHaveLength(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
