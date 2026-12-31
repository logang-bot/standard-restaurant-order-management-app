import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CancelledOrder } from '@/lib/cancelledOrders'
import { FakeBackend } from '@/test/fakeBackend'
import { noSales, sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { button, click, front, inFront, press, settle } from '@/test/renderApp'
import { askedSales, choosePeriod, figures, onSalesDay, openSales } from '@/test/salesScreen'

const cancelled = (id: number, changes: Partial<CancelledOrder> = {}): CancelledOrder => ({
  id,
  businessDay: '2026-12-05',
  number: id,
  customerName: `Cliente ${id}`,
  reason: 'El cliente se fue',
  cancelledBy: 'Ana',
  ...changes,
})
/** The newest first. */
const many = (count: number) => Array.from({ length: count }, (_, i) => cancelled(count - i))
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  onSalesDay()
  backend = new FakeBackend()
  backend.sales.of['period=this_month'] = sampleSales({ from: '2026-12-01', cancelled: { ...sampleSales().cancelled, orders: 120 } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The list of this month, which has them. */
async function openList(orders: CancelledOrder[]) {
  backend.sales.cancelled = orders
  await openSales(backend)
  await choosePeriod('Este mes')
  await clickAndWait('Ver pedidos')
}
async function clickAndWait(name: string) {
  click(name)
  await settle()
}
const rows = () => inFront().getAllByRole('row').slice(1)
const numbers = () => rows().map((row) => Number(row.querySelector('p')!.textContent!.slice(1)))
const upTo = (last: number, count: number) => Array.from({ length: count }, (_, i) => last - i)
const asked = () => backend.calls.filter((call) => call.path === '/api/sales/cancelled').map((call) => call.text)
const dialogs = () => screen.queryAllByRole('dialog')

describe('Ver pedidos', () => {
  it('lists each one with its day, its customer, why and who', async () => {
    await openList([cancelled(12, { customerName: 'Carla' }), cancelled(9, { reason: null, cancelledBy: 'Luis' })])
    expect(front()).toHaveAccessibleName('Pedidos anulados')
    expect(front()).toHaveAccessibleDescription('1 dic – 30 dic · 120 pedidos')
    expect(rows().map((row) => within(row).getAllByRole('cell').map((cell) => [...cell.childNodes].map((node) => node.textContent)))).toEqual([
      [['#12', '5 dic'], ['Carla', 'El cliente se fue'], ['Ana']],
      [['#9', '5 dic'], ['Cliente 9', 'Deshecho al registrar'], ['Luis']],
    ])
    expect(asked()).toEqual(['from=2026-12-01&to=2026-12-30'])
  })

  it('brings 50 at a time', async () => {
    await openList(many(120))
    expect(numbers()).toEqual(upTo(120, 50))
    await clickAndWait('Ver más')
    expect(numbers()).toEqual(upTo(120, 100))
    await clickAndWait('Ver más')
    expect(numbers()).toEqual(upTo(120, 120))
    expect(inFront().queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument()
    expect(asked().slice(1)).toEqual(['from=2026-12-01&to=2026-12-30&before=71', 'from=2026-12-01&to=2026-12-30&before=21'])
  })

  it.each([0, 1])('has one that is cancelled meanwhile, and none is missing after %i more pages', async (pages) => {
    await openList(many(70))
    for (let i = 0; i < pages; i++) await clickAndWait('Ver más')
    backend.sales.cancelled = many(71)
    await announce('orders.changed')
    expect(numbers()).toEqual(upTo(71, pages === 0 ? 50 : 71))
    if (pages === 0) await clickAndWait('Ver más')
    expect(numbers()).toEqual(upTo(71, 71))
  })

  it('says that the next ones could not be loaded, and can try again', async () => {
    await openList(many(60))
    backend.unreachable('GET', '/api/sales/cancelled')
    await clickAndWait('Ver más')
    expect(inFront().getByRole('alert')).toHaveTextContent('No se pudieron cargar los siguientes. Intente de nuevo.')
    expect(numbers()).toHaveLength(50)
    backend.accept('GET', '/api/sales/cancelled')
    await clickAndWait('Ver más')
    expect(numbers()).toHaveLength(60)
    expect(inFront().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that none could be loaded', async () => {
    backend.unreachable('GET', '/api/sales/cancelled')
    await openList(many(3))
    expect(inFront().getByRole('alert')).toHaveTextContent('No se pudieron cargar los pedidos anulados.')
    backend.accept('GET', '/api/sales/cancelled')
    await clickAndWait('Reintentar')
    expect(numbers()).toEqual([3, 2, 1])
  })

  it.each(['Cerrar', 'Escape'])('leaves Ventas as it was with %s, with the focus where it was', async (how) => {
    await openSales(backend)
    backend.sales.cancelled = many(2)
    await choosePeriod('Este mes')
    button('Ver pedidos').focus()
    await clickAndWait('Ver pedidos')
    const before = figures()
    if (how === 'Escape') await press(how)
    else await clickAndWait(how)
    await act(() => new Promise((resolve) => setTimeout(resolve)))
    expect(dialogs()).toHaveLength(0)
    expect(figures()).toEqual(before)
    expect(askedSales(backend).at(-1)).toBe('period=this_month')
    expect(button('Ver pedidos')).toHaveFocus()
  })

  it('is there also when nothing was sold, and not without cancelled orders', async () => {
    backend.sales.of['period=today'] = noSales({ cancelled: sampleSales().cancelled })
    backend.sales.of['period=yesterday'] = sampleSales({ cancelled: { orders: 0, reasons: [], others: 0 } })
    await openSales(backend)
    expect(button('Ver pedidos')).toBeInTheDocument()
    await choosePeriod('Ayer')
    expect(screen.queryByRole('button', { name: 'Ver pedidos' })).not.toBeInTheDocument()
  })
})
