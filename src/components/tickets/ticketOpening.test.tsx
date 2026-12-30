import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FakeBackend, json, orderList, refusal, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { openCounter } from '@/test/orderView'
import { front, reduceMotion, settle } from '@/test/renderApp'

const TICKET = '/api/orders/12/ticket'
let answer: (response: Response) => void

beforeEach(async () => {
  FakeSocket.reset()
  reduceMotion()
  const backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(12)])
  backend.answer('GET', TICKET, () => new Promise((resolve) => (answer = resolve)))
  await openCounter(backend)
  fireEvent.click(screen.getByRole('button', { name: /^Más opciones del pedido/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ticket' }))
  await settle()
})
afterEach(() => vi.unstubAllGlobals())

const arrives = async (response: Response) => {
  await act(async () => answer(response))
  await settle()
}

it('opens with its ticket, and not empty, so that its size does not change while it grows', async () => {
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await arrives(json(200, { paperMm: 80, columns: 48, lines: [{ text: 'Cliente: Carla', bold: false }] }))
  expect(front()).toHaveTextContent('Cliente: Carla')
})

it('opens too when there is no ticket to show, to say so', async () => {
  await arrives(refusal(500, 'internal'))
  expect(front()).toHaveTextContent('No se pudo cargar el ticket.')
})
