import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FakeBackend, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, bar, barLines, inCard, openCounter, openPill, register, said, saveButton, tap } from '@/test/orderView'

const SEVEN = '/api/orders/7'
let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(7)])
})
afterEach(() => vi.unstubAllGlobals())

const problem = () => bar().queryByRole('alert')?.textContent
const sent = () => backend.writes.map(({ body }) => body as { version: number; lines: { itemId: number }[] })

/** Adds *Api* to #7, which is saved without an answer. */
async function addApi() {
  await openCounter(backend)
  fireEvent.click(inCard(7).getByRole('button', { name: /^Editar/ }))
  tap('Api')
  backend.loseAnswer('PUT', SEVEN)
  await register()
  backend.accept('PUT', SEVEN)
}

it('does not take its own changes for somebody else’s, and can be sent again', async () => {
  await addApi()
  await announce('orders.changed')
  expect(problem()).toBeUndefined()
  await register()
  expect(sent()[1]!.lines).toEqual(sent()[0]!.lines)
  expect(barLines()).toEqual([])
  expect(said()).toEqual(['Cambios del pedido #7 guardados'])
})

it('goes on from what was saved when there are more changes', async () => {
  await addApi()
  await announce('orders.changed')
  openPill('Bebidas')
  tap('Limonada')
  await register()
  expect(sent()[1]).toMatchObject({ version: 2, lines: [{ itemId: 11 }, { itemId: 31 }, { itemId: 32 }] })
})

it('goes on from what was saved also after more changes that were never received', async () => {
  await addApi()
  await announce('orders.changed')
  openPill('Bebidas')
  tap('Limonada')
  backend.unreachable('PUT', SEVEN)
  await register()
  await announce('orders.changed')
  expect(problem()).toBeUndefined()
  expect(saveButton()).toBeEnabled()
})

it('counts what was saved as part of the order when a dish runs out', async () => {
  await addApi()
  backend.changeItem(31, { soldOut: true })
  await announce('menu.changed')
  await announce('orders.changed')
  expect(saveButton()).toBeEnabled()
})

it('still says when another window changed the order', async () => {
  await addApi()
  backend.changeOrder(7, { version: 3, customerName: 'Otra' })
  await announce('orders.changed')
  expect(problem()).toContain('El pedido #7 cambió mientras lo editaba.')
})
