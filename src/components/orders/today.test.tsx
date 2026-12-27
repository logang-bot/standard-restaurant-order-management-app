import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order, OrderStatus } from '@/lib/orders'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, bar, barForm, barLines, card, cardNumbers, chooseUser, customer, highlighted, inCard, lineOf, nameCustomer,
  openCounter, openPill, register, said, saveButton, tap, tile, today,
} from '@/test/orderView'
import { askManage, button, click, openManage, press, reduceMotion, settle } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ORDERS = '/api/orders'
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const ordersChanged = () => announce('orders.changed')
const service = (name: string) => bar().getByRole<HTMLInputElement>('radio', { name })
const undoButton = () => screen.queryByRole('button', { name: /^Deshacer pedido/ })
const editButton = (number: number) => inCard(number).queryByRole('button', { name: `Editar el pedido #${number}` })
const requests = (method: string) =>
  backend.calls.filter((c) => c.method === method && c.path.startsWith(ORDERS)).map((c) => [c.path, c.body])
async function edit(number: number) {
  fireEvent.click(editButton(number)!)
  await settle()
}
/** Registers *Silpancho* for *Carla*. */
async function registerCarla() {
  tap('Silpancho')
  nameCustomer('Carla')
  await register()
}

describe('Pedidos de hoy', () => {
  it('has the newest first and how many are in progress', async () => {
    const statuses: OrderStatus[] = ['delivered', 'ready', 'preparing', 'new']
    backend.orders = orderList(statuses.map((status, i) => sampleOrder(4 - i, { status })))
    await openCounter(backend)
    expect(cardNumbers()).toEqual(['#4', '#3', '#2', '#1'])
    expect(today().getByText('3 en curso')).toBeInTheDocument()
    backend.orders = orderList([sampleOrder(5), ...backend.orders.orders])
    await ordersChanged()
    expect(cardNumbers()[0]).toBe('#5')
    expect(today().getByText('4 en curso')).toBeInTheDocument()
  })

  it('slides in only an order that is added', async () => {
    backend.orders = orderList([sampleOrder(1, { createdAt: minutesAgo(5) })])
    await openCounter(backend)
    const slidesIn = (number: number) => card(number).closest('li')!.className.includes('animate-card-in')
    expect(slidesIn(1)).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await registerCarla()
    expect([slidesIn(2), slidesIn(1)]).toEqual([true, false])
  })

  it('shows everything about an order on its card', async () => {
    const lines = [
      { itemId: 11, name: 'Silpancho', unitPriceCentavos: 3500, quantity: 2, note: 'uno sin cebolla' },
      { itemId: 31, name: 'Api', unitPriceCentavos: 650, quantity: 1, note: '' },
    ]
    backend.orders = orderList([
      sampleOrder(7, { customerName: 'Doña Elena', createdAt: minutesAgo(7), totalCentavos: 7650, lines, service: 'takeaway' }),
    ])
    await openCounter(backend)
    for (const text of ['#7', 'Doña Elena', 'Nuevo', '2×Silpancho', 'uno sin cebolla', '1×Api', 'Para llevar', 'hace 7 min', 'por Ana']) {
      expect(card(7)).toHaveTextContent(text)
    }
    expect(card(7)).toHaveTextContent(/Bs\s76,50/)
  })

  it.each([
    ['new', 'Nuevo'],
    ['preparing', 'Preparando'],
    ['ready', 'Listo'],
    ['delivered', 'Entregado'],
    ['cancelled', 'Anulado'],
  ] as const)('says that an order is %s', async (status, text) => {
    backend.orders = orderList([sampleOrder(1, { status })])
    await openCounter(backend)
    expect(card(1)).toHaveTextContent(text)
    expect(editButton(1) !== null).toBe(status === 'new')
  })

  it('shows an undone order smaller, without its dishes', async () => {
    backend.orders = orderList([sampleOrder(9, { status: 'cancelled', undone: true })])
    await openCounter(backend)
    expect(card(9)).toHaveTextContent(/^#9Cliente 9AnuladoDeshecho al registrar$/)
    expect(today().getByText('0 en curso')).toBeInTheDocument()
  })

  it('says that there are none yet', async () => {
    await openCounter(backend)
    expect(today().getByText('Todavía no hay pedidos hoy.')).toBeInTheDocument()
  })

  it('says that they can not be loaded, and registering still works', async () => {
    backend.unreachable('GET', ORDERS)
    await openCounter(backend)
    expect(today().getByRole('alert')).toHaveTextContent('No se pudieron cargar los pedidos de hoy.')
    expect(today().queryByText('Todavía no hay pedidos hoy.')).not.toBeInTheDocument()
    await registerCarla()
    expect(said()).toContain('Pedido #1 de Carla registrado')
    backend.accept('GET', ORDERS)
    click('Reintentar')
    await settle()
    expect(cardNumbers()).toEqual(['#1'])
  })

  it('keeps the times up to date', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    backend.orders = orderList([sampleOrder(1, { createdAt: minutesAgo(2) })])
    await openCounter(backend)
    expect(card(1)).toHaveTextContent('hace 2 min')
    pass(3 * 60_000)
    expect(card(1)).toHaveTextContent('hace 5 min')
  })

  it('has an order of the day before, with its date, while it can be a duplicate', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 11, 20, 4, 2))
    const before = sampleOrder(58, { businessDay: '2026-12-19', createdAt: minutesAgo(7) })
    backend.orders = orderList([sampleOrder(59, { number: 1, createdAt: minutesAgo(0) }), before])
    await openCounter(backend)
    expect(cardNumbers()).toEqual(['#1', '#58'])
    expect(card(58)).toHaveTextContent('19 dic')
    expect(card(1)).not.toHaveTextContent('20 dic')
    pass(7.5 * 60_000)
    expect(cardNumbers()).toEqual(['#1', '#58'])
    pass(60_000)
    expect(cardNumbers()).toEqual(['#1'])
  })

  it('starts again with a new business day', async () => {
    backend.orders = orderList([sampleOrder(1, { createdAt: minutesAgo(60) })])
    await openCounter(backend)
    backend.orders = orderList([], { businessDay: '2026-12-21' })
    await announce('business_day.changed')
    expect(cardNumbers()).toEqual([])
  })
})

describe('undoing a registration', () => {
  const UNDO = '/api/orders/1/undo'
  const fakeTime = () =>
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  async function clickUndo() {
    fireEvent.click(undoButton()!)
    await settle()
  }
  const carlaIsBack = () => {
    expect([barLines(), customer().value]).toEqual([['1× Silpancho'], 'Carla'])
    expect(card(1)).toHaveTextContent('Deshecho al registrar')
    expect(undoButton()).not.toBeInTheDocument()
  }

  it('is offered for 8 seconds, with the seconds when there is no motion', async () => {
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('Carla')
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    await register()
    expect(undoButton()).toHaveTextContent('Deshacer pedido(8)')
    pass(3000)
    expect(undoButton()).toHaveTextContent('Deshacer pedido(5)')
    // The seconds are only for the eyes.
    expect(undoButton()).toHaveAccessibleName('Deshacer pedido')
    expect(said()).toEqual(['Pedido #1 de Carla registrado'])
    pass(4999)
    expect(undoButton()).toBeInTheDocument()
    pass(1)
    expect(undoButton()).not.toBeInTheDocument()
    expect(said()).toEqual([])
  })

  it('counts down with a bar when there is motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    await openCounter(backend)
    await registerCarla()
    expect(undoButton()).toHaveTextContent(/^Deshacer pedido$/)
    expect(document.querySelector('.animate-countdown')).toBeInTheDocument()
  })

  it('puts everything back in the bar, and registers it again as another order', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Silpancho')
    click('Agregar nota: Silpancho')
    click('sin cebolla')
    click('Guardar')
    nameCustomer('Carla')
    fireEvent.click(service('Para llevar'))
    await register()
    fireEvent.click(undoButton()!)
    await settle()
    expect(requests('POST').at(-1)![0]).toBe('/api/orders/1/undo')
    expect(card(1)).toHaveTextContent('Deshecho al registrar')
    expect([barLines(), customer().value]).toEqual([['2× Silpancho'], 'Carla'])
    expect(lineOf('Silpancho').getByText('sin cebolla')).toBeInTheDocument()
    expect(service('Para llevar')).toBeChecked()
    expect(undoButton()).not.toBeInTheDocument()
    expect(said()).toEqual(['Pedido #1 deshecho. Ya puede corregirlo.'])

    tap('Api')
    await register()
    expect(cardNumbers()).toEqual(['#2', '#1'])
    const keys = requests('POST').filter(([path]) => path === ORDERS).map(([, body]) => (body as { idempotencyKey: string }).idempotencyKey)
    expect(new Set(keys).size).toBe(2)
  })

  it('sets an order already begun aside, and brings it back', async () => {
    await openCounter(backend)
    await registerCarla()
    tap('Api')
    fireEvent.click(undoButton()!)
    await settle()
    expect([barLines(), customer().value]).toEqual([['1× Silpancho'], 'Carla'])
    expect(barForm()).toHaveTextContent('Hay otro pedido sin terminar: vuelve después de este')
    await register()
    expect([barLines(), customer().value]).toEqual([['1× Api'], ''])
    expect(barForm()).not.toHaveTextContent('sin terminar')
    expect(said()).toEqual(['Vuelve el pedido que estaba sin terminar', 'Pedido #2 de Carla registrado'])
  })

  it('goes away when the order is edited, moves on or is changed elsewhere', async () => {
    await openCounter(backend)
    await registerCarla()
    await edit(1)
    expect(undoButton()).not.toBeInTheDocument()
    click('Descartar')
    expect(undoButton()).toBeInTheDocument()
    backend.changeOrder(1, { version: 2 })
    await ordersChanged()
    expect(undoButton()).not.toBeInTheDocument()

    await registerCarla()
    expect(undoButton()).toBeInTheDocument()
    backend.changeOrder(2, { status: 'preparing' })
    await ordersChanged()
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('does not start the time again when an edit is discarded', async () => {
    await openCounter(backend)
    fakeTime()
    await registerCarla()
    pass(3000)
    await edit(1)
    pass(2000)
    click('Descartar')
    expect(undoButton()).toHaveTextContent('Deshacer pedido(3)')
    pass(2999)
    expect(undoButton()).toBeInTheDocument()
    pass(1)
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('is not offered again by discarding an edit after its time', async () => {
    await openCounter(backend)
    fakeTime()
    await registerCarla()
    await edit(1)
    pass(60_000)
    click('Descartar')
    expect(undoButton()).not.toBeInTheDocument()
    expect(said()).toEqual([])
  })

  it('goes on with the bar where it was', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    await openCounter(backend)
    fakeTime()
    await registerCarla()
    const left = () => document.querySelector<HTMLElement>('.animate-countdown')!.style.animationDelay
    expect(left()).toBe('0ms')
    pass(3000)
    await edit(1)
    click('Descartar')
    expect(left()).toBe('-3000ms')
  })

  it('is not offered for an order that an earlier try saved long ago', async () => {
    await openCounter(backend)
    const saved = sampleOrder(1, { customerName: 'Carla', createdAt: minutesAgo(1) })
    backend.answer('POST', ORDERS, () => json(200, saved))
    await registerCarla()
    expect(said()).toEqual(['Pedido #1 de Carla registrado'])
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('keeps the next order from being registered while it is on its way', async () => {
    await openCounter(backend)
    await registerCarla()
    tap('Api')
    nameCustomer('Luz')
    let answer = () => {}
    backend.answer('POST', UNDO, () => new Promise((resolve) => {
      answer = () => resolve(backend.changeOrder(1, { status: 'cancelled', undone: true }))
    }))
    await clickUndo()
    const posts = requests('POST').length
    expect(saveButton()).toBeDisabled()
    fireEvent.submit(barForm())
    await settle()
    expect(requests('POST')).toHaveLength(posts)
    answer()
    await settle()
    carlaIsBack()
    expect(saveButton()).toBeEnabled()
  })

  it('goes away when someone leaves the order view', async () => {
    await openCounter(backend)
    await registerCarla()
    await openManage()
    expect(undoButton()).not.toBeInTheDocument()
    click('Volver a pedidos')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('stays when another message arrives', async () => {
    await openCounter(backend)
    await registerCarla()
    fireEvent.contextMenu(tile('Api'))
    click('Marcar agotado')
    await settle()
    expect(said()).toEqual(['«Api» marcado como agotado', 'Pedido #1 de Carla registrado'])
    expect(undoButton()).toBeInTheDocument()
    // Emptying the bar can be undone at the same time.
    nameCustomer('Luz')
    click('Vaciar')
    expect(screen.getAllByRole('button', { name: /^Deshacer/ })).toHaveLength(2)
  })

  it.each([
    ['is refused', () => backend.refuse('POST', UNDO, 409, 'order_not_editable'), 'ya no se puede cambiar', false],
    ['is late', () => backend.refuse('POST', UNDO, 409, 'order_undo_expired'), 'Ya pasó el tiempo', false],
    ['can not be sent', () => backend.unreachable('POST', UNDO), 'No se pudo deshacer el pedido #1. Pulse «Deshacer pedido» otra vez.', true],
    ['fails', () => backend.refuse('POST', UNDO, 500, 'internal'), 'Ocurrió un error interno', true],
  ])('changes nothing when it %s', async (_how, fail, text, again) => {
    await openCounter(backend)
    await registerCarla()
    tap('Api')
    fail()
    fireEvent.click(undoButton()!)
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(text)
    expect(card(1)).toHaveTextContent('Nuevo')
    expect(barLines()).toEqual(['1× Api'])
    // Only when it could still work.
    expect(undoButton() !== null).toBe(again)
  })

  it('can be tried again after a failed connection', async () => {
    await openCounter(backend)
    await registerCarla()
    backend.unreachable('POST', UNDO)
    await clickUndo()
    backend.accept('POST', UNDO)
    await clickUndo()
    carlaIsBack()
  })

  it('can be tried again once someone says who is working', async () => {
    await openCounter(backend)
    await registerCarla()
    backend.access = { ...backend.access, employees: backend.access.employees.filter((e) => e.name !== 'Ana') }
    backend.refuse('POST', UNDO, 403, 'session_required')
    await clickUndo()
    backend.accept('POST', UNDO)
    await chooseUser(/^Luis/)
    await clickUndo()
    carlaIsBack()
  })

  it('brings the dishes back when it had worked and its answer was lost', async () => {
    await openCounter(backend)
    await registerCarla()
    backend.answer('POST', UNDO, () => {
      backend.changeOrder(1, { status: 'cancelled', undone: true })
      return Promise.reject(new TypeError('fetch failed'))
    })
    await clickUndo()
    expect(card(1)).toHaveTextContent('Deshecho al registrar')
    expect(barLines()).toEqual([])
    backend.accept('POST', UNDO)
    await clickUndo()
    carlaIsBack()
  })

  it('is offered for 8 more seconds after it failed, and never past the 30 of the backend', async () => {
    await openCounter(backend)
    fakeTime()
    await registerCarla()
    backend.unreachable('POST', UNDO)
    for (const left of ['(8)', '(8)', '(8)', '(2)']) {
      pass(7000)
      await clickUndo()
      expect(undoButton()).toHaveTextContent(left)
    }
    pass(2000)
    expect(undoButton()).not.toBeInTheDocument()
  })
})

describe('editing an order', () => {
  const seven = (changes: Partial<Order> = {}) =>
    sampleOrder(7, { customerName: 'Elena', totalCentavos: 7000, lines: [{ ...sampleOrder(7).lines[0]!, quantity: 2 }], ...changes })
  async function editSeven() {
    backend.orders = orderList([sampleOrder(8), seven()])
    await openCounter(backend)
    await edit(7)
  }

  it('loads it in the bar and saves the changes', async () => {
    await editSeven()
    expect(barForm()).toHaveTextContent('Editando el pedido #7')
    expect([barLines(), customer().value]).toEqual([['2× Silpancho'], 'Elena'])
    // One at a time.
    expect([editButton(7), editButton(8)]).toEqual([null, null])
    tap('Api')
    expect(saveButton()).toHaveTextContent(/^Guardar cambios · Bs\s76,50$/)
    await register()
    expect(requests('PUT')).toEqual([
      ['/api/orders/7', {
        version: 1,
        customerName: 'Elena',
        service: 'dine_in',
        lines: [{ itemId: 11, quantity: 2, note: '' }, { itemId: 31, quantity: 1, note: '' }],
        totalCentavos: 7650,
      }],
    ])
    expect(inCard(7).getByText('Api')).toBeInTheDocument()
    expect(card(7)).toHaveTextContent(/Bs\s76,50/)
    expect(said()).toEqual(['Cambios del pedido #7 guardados'])
    expect(highlighted()).toEqual(['#7'])
    expect([barLines(), customer().value]).toEqual([[], ''])
    expect(editButton(7)).toBeInTheDocument()
  })

  it('leaves it as it was when it is discarded', async () => {
    await editSeven()
    tap('Api')
    click('Descartar')
    expect(barLines()).toEqual([])
    expect(requests('PUT')).toEqual([])
    expect(card(7)).not.toHaveTextContent('Api')
  })

  it('can not be saved without dishes', async () => {
    await editSeven()
    click('Quitar uno: Silpancho')
    click('Quitar uno: Silpancho')
    expect(saveButton()).toBeDisabled()
    expect(button('Descartar')).toBeEnabled()
  })

  it('sets a half-made order aside and brings it back', async () => {
    backend.orders = orderList([seven()])
    await openCounter(backend)
    tap('Api', 'Api')
    nameCustomer('Rosa')
    await edit(7)
    expect(barForm()).toHaveTextContent('Hay otro pedido sin terminar: vuelve después de este')
    nameCustomer('Elena Paz')
    await register()
    expect(card(7)).toHaveTextContent('Elena Paz')
    expect([barLines(), customer().value]).toEqual([['2× Api'], 'Rosa'])
    expect(said()).toEqual(['Cambios del pedido #7 guardados. Vuelve el pedido de Rosa'])
  })

  it('says which order comes back when it is discarded', async () => {
    backend.orders = orderList([seven()])
    await openCounter(backend)
    tap('Api')
    nameCustomer('Rosa')
    await edit(7)
    click('Descartar')
    expect(said()).toEqual(['Vuelve el pedido de Rosa'])
  })

  it('can wait too, while a registration is undone', async () => {
    backend.orders = orderList([seven()])
    await openCounter(backend)
    await registerCarla()
    tap('Api')
    await edit(7)
    fireEvent.click(undoButton()!)
    await settle()
    expect(barForm()).toHaveTextContent('Hay 2 pedidos sin terminar: vuelven después de este')
    click('Vaciar')
    expect(said()).toContain('Vuelve el pedido #7')
    expect(barForm()).toHaveTextContent('Editando el pedido #7')
  })

  it('says what to do when the changes can not be sent', async () => {
    await editSeven()
    tap('Api')
    backend.unreachable('PUT', '/api/orders/7')
    await register()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudieron guardar los cambios. Pulse «Guardar cambios» otra vez.',
    )
    expect(barLines()).toEqual(['2× Silpancho', '1× Api'])
  })

  it('says what keeps the changes from being saved', async () => {
    await editSeven()
    tap('Silpancho', 'Api')
    backend.changeItem(11, { soldOut: true })
    backend.changeItem(31, { soldOut: true })
    await announce('menu.changed')
    const status = () => bar().getByRole('status')
    // It already had 2, which can stay.
    expect(status()).toHaveTextContent('Baje «Silpancho» a 2 para guardar')
    click('Quitar uno: Silpancho')
    expect(status()).toHaveTextContent('Quite «Api» para guardar')
    click('Quitar uno: Api')
    expect(status()).toBeEmptyDOMElement()
  })

  it('keeps the place of the buttons while it is saved or another is edited', async () => {
    await editSeven()
    // Nobody can reach them, but nothing moves.
    expect([editButton(7), editButton(8)]).toEqual([null, null])
    for (const number of [7, 8]) {
      const place = card(number).querySelector('button')
      expect(place).toHaveTextContent('Editar')
      expect(place).not.toBeVisible()
    }
    click('Descartar')
    tap('Api')
    nameCustomer('Luz')
    let answer = () => {}
    backend.answer('POST', ORDERS, () => new Promise((resolve) => {
      answer = () => resolve(json(201, sampleOrder(9, { customerName: 'Luz' })))
    }))
    fireEvent.click(saveButton())
    expect(editButton(8)).toBeDisabled()
    answer()
    await settle()
    expect(editButton(8)).toBeEnabled()
  })

  it('keeps the price, and a dish that ran out can not go up', async () => {
    await editSeven()
    backend.changeItem(11, { soldOut: true, priceCentavos: 4000 })
    await announce('menu.changed')
    expect(saveButton()).toHaveTextContent(/Bs\s70,00/)
    expect(saveButton()).toBeEnabled()
    const more = () => lineOf('Silpancho').getByRole('button', { name: /^Agregar uno/ })
    expect(more()).toBeDisabled()
    click('Quitar uno: Silpancho')
    expect(more()).toBeEnabled()
    fireEvent.click(more())
    expect(more()).toBeDisabled()
    expect(barLines()).toEqual(['2× Silpancho'])
  })

  it('keeps what it had of a dish that is marked sold out from its tile', async () => {
    await editSeven()
    openPill('Platos')
    tap('Silpancho')
    fireEvent.contextMenu(tile('Silpancho'))
    expect(screen.getByRole('dialog')).toHaveTextContent('También se quitará del pedido actual (1×).')
    click('Marcar agotado')
    await settle()
    expect(barLines()).toEqual(['2× Silpancho'])
    expect(saveButton()).toBeEnabled()
    // Nothing is taken from what it already had.
    click('Quitar uno: Silpancho')
    fireEvent.contextMenu(tile('Silpancho'))
    click('Sí, disponible')
    await settle()
    fireEvent.contextMenu(tile('Silpancho'))
    expect(screen.getByRole('dialog')).not.toHaveTextContent('También se quitará')
    await press('Escape')
  })
})

describe('an order that changes while it is edited', () => {
  async function editSeven() {
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    await edit(7)
    tap('Api')
  }
  function onlyDiscard(text: string) {
    const puts = requests('PUT').length
    expect(bar().getByRole('alert')).toHaveTextContent(text)
    expect(bar().queryByRole('button', { name: /^Guarda/ })).not.toBeInTheDocument()
    expect(service('Para llevar')).toBeDisabled()
    // The dishes can still be read, also those that have to be scrolled to.
    expect(bar().queryByRole('button', { name: /^(Agregar|Quitar)/ })).not.toBeInTheDocument()
    expect(barForm().querySelector('ul')!.closest('[inert]')).toBeNull()
    fireEvent.submit(barForm())
    expect(requests('PUT')).toHaveLength(puts)
    tap('Api')
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
    click('Descartar')
    expect(barLines()).toEqual([])
  }

  it('can only be discarded once it is being prepared', async () => {
    await editSeven()
    backend.changeOrder(7, { status: 'preparing' })
    await ordersChanged()
    onlyDiscard('El pedido #7 ya no se puede cambiar.')
  })

  it('can only be discarded once another window changed it', async () => {
    await editSeven()
    backend.changeOrder(7, { version: 2, customerName: 'Otra' })
    await ordersChanged()
    onlyDiscard('El pedido #7 cambió mientras lo editaba.')
  })

  it.each([
    ['order_not_editable', 'El pedido #7 ya no se puede cambiar.'],
    ['order_changed', 'El pedido #7 cambió mientras lo editaba.'],
  ])('says so also when the backend refuses it with %s', async (code, text) => {
    await editSeven()
    backend.refuse('PUT', '/api/orders/7', 409, code)
    const loads = () => requests('GET').length
    const before = loads()
    await register()
    expect(loads()).toBe(before + 1)
    onlyDiscard(text)
  })

  it('does not take its own changes for somebody else’s', async () => {
    await editSeven()
    let answer = () => {}
    const saved = sampleOrder(7, { version: 2 })
    backend.answer('PUT', '/api/orders/7', () => new Promise((resolve) => (answer = () => resolve(json(200, saved)))))
    fireEvent.click(saveButton())
    // The news arrives before the answer.
    backend.changeOrder(7, { version: 2 })
    await ordersChanged()
    expect(bar().queryByRole('alert')).not.toBeInTheDocument()
    answer()
    await settle()
    expect(barLines()).toEqual([])
    expect(said()).toEqual(['Cambios del pedido #7 guardados'])
  })
})

describe('leaving while an order is being saved', () => {
  it('says how it went from Administrar', async () => {
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('Carla')
    let answer = () => {}
    backend.answer('POST', ORDERS, () => new Promise((resolve) => {
      answer = () => resolve(json(201, sampleOrder(1, { customerName: 'Carla' })))
    }))
    fireEvent.click(saveButton())
    await askManage()
    await press('1111')
    answer()
    await settle()
    expect(said()).toContain('Pedido #1 de Carla registrado')
    click('Volver a pedidos')
    expect(barLines()).toEqual([])
    expect(cardNumbers()).toEqual(['#1'])
  })
})
