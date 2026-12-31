import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/lib/orders'
import { FakeBackend, json, orderList, sampleAccess, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { fakeTicketDay } from '@/test/fakeTickets'
import { announce } from '@/test/orderView'
import {
  button, click, front, goTo, inFront, nav, openManage, press, reduceMotion, renderApp, rows, settle, startApp,
} from '@/test/renderApp'

const choosePlace = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: choosePlace }))

const PATH = '/api/tickets'
/** Dates without a year in the UI, whenever the tests run. */
const YEAR = new Date().getFullYear()
const on = (monthAndDay: string) => `${YEAR}-${monthAndDay}`
const TODAY = on('12-20')
const at = (hours: number, minutes: number) => new Date(YEAR, 11, 20, hours, minutes).toISOString()
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  choosePlace.mockReset()
  backend = new FakeBackend()
  backend.orders = orderList([], { businessDay: TODAY })
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

const order = (n: number, changes: Partial<Order> = {}) => sampleOrder(n, { businessDay: TODAY, ...changes })
/** Today's, and those of other days, as the backend has them. */
function withOrders(today: Order[], older: Order[] = []) {
  backend.orders = orderList(today, { businessDay: TODAY })
  backend.older = older
}
/** The example of the spec: #1 to #4, two of them void. */
const four = () => [
  order(1, { status: 'delivered', createdAt: at(12, 41) }),
  order(2, { status: 'cancelled', cancelReason: 'Pedido repetido', createdAt: at(12, 50) }),
  order(3, { status: 'cancelled', undone: true, createdAt: at(13, 5) }),
  order(4, { createdAt: at(13, 7), totalCentavos: 123_450 }),
]
async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Talonarios')
  await settle()
}
/** Which day and how many, below the title. */
const summary = () => screen.getByRole('heading', { name: 'Talonarios' }).nextElementSibling?.textContent
const numbers = () => rows().map((row) => within(row).getAllByRole('cell')[0]!.textContent)
const go = async (name: string) => {
  click(name)
  await settle()
}
const asked = () => backend.calls.filter((call) => call.path === PATH).map((call) => call.text)
const dialogs = () => screen.queryAllByRole('dialog')

describe('Talonarios', () => {
  it('comes after Empleados in Administrar', async () => {
    await open()
    expect(within(nav()).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Volver a pedidos', 'Productos', 'Categorías', 'Mesas', 'Empleados', 'Ventas', 'Talonarios', 'Copias de seguridad', 'Ajustes',
    ])
  })

  it('lists every number of today with its time, customer, status and total', async () => {
    withOrders(four().reverse(), [order(9, { businessDay: on('12-19') })])
    await open()
    expect(rows().map((row) => within(row).getAllByRole('cell').slice(0, 5).map((cell) => cell.textContent))).toEqual([
      ['1', '12:41', 'Cliente 1', 'Emitido', 'Bs\u00a035,00'],
      ['2', '12:50', 'Cliente 2Motivo: Pedido repetido', 'Anulado', 'Bs\u00a035,00'],
      ['3', '13:05', 'Cliente 3Deshecho al registrar', 'Anulado', 'Bs\u00a035,00'],
      ['4', '13:07', 'Cliente 4', 'Emitido', 'Bs\u00a01.234,50'],
    ])
    expect(rows().map((row) => within(row).getAllByRole('cell')[4]!.className.includes('line-through'))).toEqual([
      false, true, true, false,
    ])
    expect(summary()).toBe('Hoy, 20 dic · 2 emitidos · 2 anulados')
    expect(screen.getByText('Sin saltos en la numeración')).toBeInTheDocument()
  })

  it('counts one of each', async () => {
    withOrders([order(2, { status: 'cancelled', cancelReason: 'x' }), order(1)])
    await open()
    expect(summary()).toBe('Hoy, 20 dic · 1 emitido · 1 anulado')
  })

  it('says that a day has no orders, and nothing about its numbering', async () => {
    await open()
    expect(screen.getByText('Todavía no hay pedidos hoy.')).toBeInTheDocument()
    expect(summary()).toBe('Hoy, 20 dic')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByText(/saltos|Falta/)).not.toBeInTheDocument()
    await go('Día anterior')
    expect(screen.getByText('No hay pedidos en este día.')).toBeInTheDocument()
  })

  it.each([
    [[2], 'Falta el número 1'],
    [[1, 2, 4], 'Falta el número 3'],
    [[1, 5], 'Faltan los números del 2 al 4'],
    [[1, 2, 4, 8], 'Faltan los números 3 y del 5 al 7'],
    [[2, 4, 8], 'Faltan los números 1, 3 y del 5 al 7'],
  ])('warns about what is missing when it has %j: %s', async (has, text) => {
    withOrders(has.map((n) => order(n)))
    await open()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText('Sin saltos en la numeración')).not.toBeInTheDocument()
  })

  it('says that it could not be loaded, which does not look like a day without orders', async () => {
    withOrders(four())
    backend.unreachable('GET', PATH)
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los talonarios de ese día.')
    expect(screen.queryByText(/no hay pedidos/i)).not.toBeInTheDocument()
    backend.accept('GET', PATH)
    await go('Reintentar')
    expect(numbers()).toEqual(['1', '2', '3', '4'])
  })
})

describe('the day of Talonarios', () => {
  const yesterday = order(50, { businessDay: on('12-19'), number: 1, customerName: 'Rosa' })
  const fifth = order(40, { businessDay: on('12-05'), number: 1, customerName: 'Luz' })
  const openToday = async () => {
    withOrders([order(1)], [yesterday, fifth])
    await open()
  }

  it('goes to the previous one, to the next one and back to today', async () => {
    await openToday()
    expect(button('Día siguiente')).toBeDisabled()
    expect(button('Hoy')).toBeDisabled()
    await go('Día anterior')
    expect(summary()).toBe('19 dic · 1 emitido · 0 anulados')
    expect(rows()[0]).toHaveTextContent('Rosa')
    await go('Día anterior')
    expect(summary()).toBe('18 dic')
    await go('Día siguiente')
    expect(summary()).toMatch(/^19 dic/)
    await go('Hoy')
    expect(summary()).toMatch(/^Hoy, 20 dic/)
    expect(asked()).toEqual([undefined, on('12-19'), on('12-18'), on('12-19'), undefined])
  })

  it('is picked in the calendar', async () => {
    await openToday()
    await go('Elegir el día: 20 dic')
    fireEvent.click(screen.getByRole('button', { name: /^\S+ 5 de diciembre$/ }))
    await settle()
    expect(summary()).toBe('5 dic · 1 emitido · 0 anulados')
    expect(rows()[0]).toHaveTextContent('Luz')
    expect(button('Elegir el día: 5 dic')).toBeInTheDocument()
  })

  it('is always the one of the rows, also while another one loads', async () => {
    await openToday()
    let answer = () => {}
    backend.answer('GET', PATH, (_body, _headers, day) => new Promise((resolve) => {
      answer = () => resolve(json(200, fakeTicketDay([yesterday], TODAY, day)))
    }))
    await go('Día anterior')
    expect(summary()).toMatch(/^Hoy, 20 dic/)
    expect(rows()[0]).toHaveTextContent('Cliente 1')
    expect(button('Elegir el día: 20 dic')).toBeInTheDocument()
    answer()
    await settle()
    expect(summary()).toMatch(/^19 dic/)
    expect(rows()[0]).toHaveTextContent('Rosa')
  })

  it('goes two days back with two quick clicks', async () => {
    await openToday()
    click('Día anterior')
    await go('Día anterior')
    expect(summary()).toBe('18 dic')
  })

  it('says which one could not be loaded, without the rows of the one before', async () => {
    await openToday()
    backend.unreachable('GET', PATH)
    await go('Día anterior')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(button('Elegir el día: 19 dic')).toBeInTheDocument()
    backend.accept('GET', PATH)
    await go('Hoy')
    expect(rows()[0]).toHaveTextContent('Cliente 1')
  })

  it('moves on with the business day, unless another one was chosen', async () => {
    await openToday()
    const nextDay = async (day: string) => {
      backend.older = [...backend.orders.orders, ...backend.older]
      backend.orders = orderList([], { businessDay: on(day) })
      await announce('business_day.changed')
    }
    await nextDay('12-21')
    expect(summary()).toBe('Hoy, 21 dic')
    await go('Día anterior')
    await nextDay('12-22')
    expect(summary()).toMatch(/^20 dic · 1 emitido/)
    await go('Hoy')
    expect(summary()).toBe('Hoy, 22 dic')
  })

  it('follows the business day again after coming back to today step by step', async () => {
    await openToday()
    await go('Día anterior')
    await go('Día siguiente')
    backend.orders = orderList([], { businessDay: on('12-21') })
    await announce('business_day.changed')
    expect(summary()).toBe('Hoy, 21 dic')
  })

  it('stays while switching sections, and is today again after leaving Administrar', async () => {
    await openToday()
    await go('Día anterior')
    goTo('Productos')
    goTo('Talonarios')
    expect(summary()).toMatch(/^19 dic/)
    click('Volver a pedidos')
    await openManage()
    goTo('Talonarios')
    await settle()
    expect(summary()).toMatch(/^Hoy, 20 dic/)
  })
})

describe('a ticket of Talonarios', () => {
  it('opens from its row, and closing it goes back to the list', async () => {
    withOrders(four())
    await open()
    await go('Ver ticket del pedido #2')
    expect(front()).toHaveTextContent('Ticket del pedido #2')
    expect(front()).toHaveTextContent('*** ANULADO ***')
    await press('Escape')
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(numbers()).toEqual(['1', '2', '3', '4'])
    await vi.waitFor(() => expect(button('Ver ticket del pedido #2')).toHaveFocus())
  })

  it('and its row show an order that another window cancels', async () => {
    withOrders(four())
    await open()
    await go('Ver ticket del pedido #4')
    backend.finish(4, { status: 'cancelled', cancelReason: 'El cliente se fue' })
    await announce('orders.changed')
    expect(front()).toHaveTextContent('Motivo: El cliente se fue')
    expect(front()).toHaveTextContent('Anulado')
    await press('Escape')
    expect(summary()).toBe('Hoy, 20 dic · 1 emitido · 3 anulados')
    expect(rows()[3]).toHaveTextContent('El cliente se fue')
  })

  it('says its date when it is of another day', async () => {
    withOrders([], [order(9, { businessDay: on('12-19'), number: 7 })])
    await open()
    await go('Día anterior')
    await go('Ver ticket del pedido #7')
    expect(front()).toHaveTextContent('Ticket del pedido #7 · 19 dic')
  })

  it('needs someone working to be saved, and does not ask for a place without them', async () => {
    ;(window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
    reduceMotion()
    backend.access = sampleAccess()
    withOrders(four())
    await startApp(backend)
    fireEvent.click(inFront().getByRole('button', { name: 'Administrar' }))
    await settle()
    await press('1111')
    goTo('Talonarios')
    await settle()
    await go('Ver ticket del pedido #1')
    await go('Generar PDF')
    expect(inFront().getByRole('alert')).toHaveTextContent(
      'Primero elija quién está atendiendo: cierre el ticket y pulse «Volver a pedidos».',
    )
    expect(choosePlace).not.toHaveBeenCalled()
    expect(backend.calls.filter((call) => call.path.endsWith('/pdf'))).toEqual([])
    expect(front()).toHaveTextContent('Cliente: Cliente 1')
  })
})
