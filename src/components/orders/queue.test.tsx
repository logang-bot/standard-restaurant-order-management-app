/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order, OrderStatus } from '@/lib/orders'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, barLines, card, cardNumbers, chooseUser, doubleClick, highlighted, inCard, nameCustomer, openCounter,
  register, said, search, tap, tile, today,
} from '@/test/orderView'
import { button, click, front, inFront, openManage, press, reduceMotion, settle, type } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const ordersChanged = () => announce('orders.changed')

/** Opens the counter with these orders, which the backend gives the newest
 *  first. */
async function openWith(...orders: Order[]) {
  backend.orders = orderList([...orders].sort((a, b) => b.id - a.id))
  await openCounter(backend)
}
const withStatus = (n: number, status: OrderStatus, changes: Partial<Order> = {}) => sampleOrder(n, { status, ...changes })
/** #3 ready, #4 and #5 being prepared, #6 and #7 new. */
const five = () => [
  withStatus(3, 'ready'), withStatus(4, 'preparing'), withStatus(5, 'preparing'), withStatus(6, 'new'), withStatus(7, 'new'),
]
/** The orders marked as the next one. */
const marked = () => cardNumbers().filter((number) => card(Number(number!.slice(1))).textContent.includes('Siguiente'))
/** What the column has, from top to bottom: the numbers and the heading. */
const column = () =>
  today().getAllByRole('listitem', { hidden: true })
    .map((row) => row.querySelector('[data-number], h3')?.textContent)
    .filter(Boolean)

const nextStep = (number: number) =>
  inCard(number).queryByRole('button', { name: /^(Empezar|Marcar)/, hidden: true })
const editButton = (number: number) => inCard(number).queryByRole('button', { name: /^Editar/, hidden: true })
/** Clicks the next step of an order, and lets the answer arrive. */
async function move(number: number) {
  fireEvent.click(nextStep(number)!)
  await settle()
}
const undoButton = () => screen.queryByRole('button', { name: 'Deshacer' })
/** The changes that were sent, without the start of their path. */
const sent = () =>
  backend.calls
    .filter((c) => c.method === 'POST' && c.path.startsWith('/api/orders/'))
    .map((c) => [c.path.replace('/api/orders/', ''), c.body])
const loads = () => backend.calls.filter((c) => c.method === 'GET' && c.path === '/api/orders').length
/** Holds the answer to a request until it is let go. */
function hold(path: string, answer: () => Response) {
  let letGo = () => {}
  backend.answer('POST', path, () => new Promise((resolve) => {
    letGo = () => resolve(answer())
  }))
  return async () => {
    letGo()
    await settle()
  }
}
const alert = () => screen.getByRole('alert')

describe('the queue', () => {
  it('has the ready orders on top, and the new ones once that is chosen in any window', async () => {
    await openWith(...five())
    expect(cardNumbers()).toEqual(['#3', '#6', '#7', '#4', '#5'])
    expect(marked()).toEqual(['#6'])
    backend.orders = { ...backend.orders, queueOrder: 'new_first' }
    await ordersChanged()
    expect(cardNumbers()).toEqual(['#6', '#7', '#4', '#5', '#3'])
    expect(marked()).toEqual(['#6'])
  })

  it('marks the one that is next as they move on', async () => {
    await openWith(...five())
    for (const [id, next] of [[6, '#7'], [7, '#4'], [4, '#5']] as const) {
      backend.changeOrder(id, { status: id === 4 ? 'ready' : 'preparing' })
      await ordersChanged()
      expect(marked()).toEqual([next])
    }
  })

  it('puts an order that was just registered at the end of the new ones', async () => {
    await openWith(...five())
    tap('Api')
    nameCustomer('Fernando')
    await register()
    expect(cardNumbers()).toEqual(['#3', '#6', '#7', '#8', '#4', '#5'])
    expect(highlighted()).toEqual(['#8'])
  })

  it('has the finished orders below, smaller, the last one first', async () => {
    await openWith(
      withStatus(1, 'delivered', { finishedAt: minutesAgo(5), createdAt: minutesAgo(30) }),
      withStatus(2, 'cancelled', { finishedAt: minutesAgo(1), cancelReason: 'El cliente se fue' }),
      withStatus(3, 'cancelled', { finishedAt: minutesAgo(3), undone: true }),
      withStatus(4, 'new'),
    )
    expect(column()).toEqual(['#4', 'Terminados', '#2', '#3', '#1'])
    expect(today().getByText('1 en curso')).toBeInTheDocument()
    expect(card(1)).toHaveTextContent(/^#1Cliente 1EntregadoEntregado hace 5 min$/)
    expect(card(2)).toHaveTextContent(/^#2Cliente 2AnuladoMotivo: El cliente se fue$/)
    expect(card(3)).toHaveTextContent(/^#3Cliente 3AnuladoDeshecho al registrar$/)
    expect(marked()).toEqual(['#4'])
  })

  it('has more room above each group and above the finished ones', async () => {
    await openWith(...five(), withStatus(2, 'delivered'))
    const apart = () =>
      today().getAllByRole('listitem', { hidden: true })
        .filter((row) => /(^| )mt-/.test(row.className))
        .map((row) => row.querySelector('[data-number], h3')!.textContent)
    expect(apart()).toEqual(['#6', '#4', 'Terminados'])
    // Without orders in progress there is nothing above to be apart from.
    for (const id of [3, 4, 5, 6, 7]) backend.finish(id, { status: 'delivered' })
    await ordersChanged()
    expect(apart()).toEqual([])
  })

  it('keeps the card of an order that finishes, so it can slide there', async () => {
    await openWith(...five())
    const before = card(3)
    backend.finish(3, { status: 'delivered' })
    await ordersChanged()
    expect(column()).toEqual(['#6', '#7', '#4', '#5', 'Terminados', '#3'])
    expect(card(3)).toBe(before)
  })

  it('lets a finished order go after 10 minutes, without any event', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    await openWith(withStatus(3, 'delivered', { createdAt: minutesAgo(30) }), withStatus(4, 'new'))
    const loads = backend.calls.length
    pass(9 * 60_000)
    expect(column()).toEqual(['#4', 'Terminados', '#3'])
    pass(2 * 60_000)
    expect(column()).toEqual(['#4'])
    expect(backend.calls).toHaveLength(loads)
  })

  it('says that nothing is in progress when the day had orders', async () => {
    await openWith(withStatus(1, 'delivered', { finishedAt: minutesAgo(11) }))
    expect(today().getByText('No hay pedidos en curso.')).toBeInTheDocument()
    expect(today().queryByText('Todavía no hay pedidos hoy.')).not.toBeInTheDocument()
    expect(today().getByText('0 en curso')).toBeInTheDocument()
    backend.orders = orderList([withStatus(2, 'new')])
    await ordersChanged()
    expect(today().queryByText('No hay pedidos en curso.')).not.toBeInTheDocument()
  })

  it('starts again with a new business day, also without what nobody finished', async () => {
    await openWith(withStatus(57, 'ready', { createdAt: minutesAgo(300) }), withStatus(58, 'new', { createdAt: minutesAgo(60) }))
    backend.orders = orderList([], { businessDay: '2026-12-21' })
    await announce('business_day.changed')
    expect(cardNumbers()).toEqual([])
    expect(today().getByText('Todavía no hay pedidos hoy.')).toBeInTheDocument()
  })
})

describe('what moves when the queue changes', () => {
  interface Motion {
    element: HTMLElement
    keyframes: Keyframe[]
    onfinish?: () => void
  }
  let motions: Motion[]
  const list = () => today().getAllByRole('list', { hidden: true })[0]!

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    motions = []
    // jsdom has neither of them: each row is 100 px below the one before it.
    HTMLElement.prototype.animate = function (this: HTMLElement, keyframes) {
      const motion: Motion = { element: this, keyframes: keyframes as Keyframe[] }
      motions.push(motion)
      return motion as unknown as Animation
    }
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return [...this.parentElement!.children].indexOf(this) * 100
    })
  })
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  })

  /** jsdom has no `AnimationEvent`, so there React waits for the older name. */
  const animationEnds = (element: Element) => {
    for (const type of ['animationend', 'webkitAnimationEnd']) fireEvent(element, new Event(type, { bubbles: true }))
  }
  /** Which cards slide, and from how far. */
  const slides = () =>
    Object.fromEntries(
      motions
        .filter(({ keyframes }) => String(keyframes[0]!.transform).startsWith('translateY'))
        .map(({ element, keyframes }) => [element.querySelector('[data-number]')?.textContent, keyframes[0]!.transform]),
    )
  /** Which cards get the ring of a new status. */
  const rings = () =>
    motions.filter(({ keyframes }) => keyframes[0]!.boxShadow)
      .map(({ element }) => element.querySelector('[data-number]')!.textContent)
  async function moveElsewhere(id: number, status: OrderStatus) {
    backend.changeOrder(id, { status })
    await ordersChanged()
  }

  it('is every card with another place, from where it was', async () => {
    await openWith(...five())
    await moveElsewhere(6, 'preparing')
    expect(cardNumbers()).toEqual(['#3', '#7', '#4', '#5', '#6'])
    expect(slides()).toEqual({
      '#7': 'translateY(100px)', '#4': 'translateY(100px)', '#5': 'translateY(100px)', '#6': 'translateY(-300px)',
    })
  })

  it('is also the card of an order that finishes', async () => {
    await openWith(withStatus(1, 'ready'), withStatus(2, 'new'))
    backend.finish(1, { status: 'delivered' })
    await ordersChanged()
    expect(slides()).toMatchObject({ '#2': 'translateY(100px)', '#1': 'translateY(-200px)' })
  })

  it('makes room for a new order, which only slides in once', async () => {
    await openWith(...five())
    await new Promise((resolve) => setTimeout(resolve, 5))
    tap('Api')
    nameCustomer('Fernando')
    await register()
    expect(slides()).toEqual({ '#4': 'translateY(-100px)', '#5': 'translateY(-100px)' })
    const row = card(8).closest('li')!
    expect(row).toHaveClass('animate-card-in')
    // The end of something else inside it is not the end of this.
    animationEnds(card(8))
    expect(row).toHaveClass('animate-card-in')
    animationEnds(row)
    // Moving it in the page would start the animation again.
    expect(row).not.toHaveClass('animate-card-in')
  })

  it('is nothing at first, on scrolling, as time passes or when the window changes its width', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    await openWith(...five())
    fireEvent.scroll(list().parentElement!.parentElement!, { target: { scrollTop: 300 } })
    pass(60_000)
    expect(motions).toEqual([])
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300)
    await moveElsewhere(6, 'preparing')
    expect(slides()).toEqual({})
  })

  it('is nothing with reduced motion', async () => {
    reduceMotion()
    await openWith(...five())
    await moveElsewhere(6, 'preparing')
    expect(cardNumbers()).toEqual(['#3', '#7', '#4', '#5', '#6'])
    expect(motions).toEqual([])
  })

  it('marks the card whose status changed, and no other', async () => {
    await openWith(...five())
    expect(rings()).toEqual([])
    await moveElsewhere(4, 'ready')
    expect(rings()).toEqual(['#4'])
    const popped = motions.filter(({ element }) => element.matches('[data-badge]')).map(({ element }) => element.textContent)
    expect(popped).toEqual(['Listo'])
    backend.changeOrder(5, { version: 2, customerName: 'Otra' })
    await ordersChanged()
    expect(rings()).toEqual(['#4'])
  })

  it('fades out a copy of a card that leaves, which nobody can click or read', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    await openWith(withStatus(3, 'delivered', { finishedAt: minutesAgo(9) }), withStatus(4, 'new'))
    pass(2 * 60_000)
    expect(column()).toEqual(['#4'])
    const copies = () => [...document.querySelectorAll('[aria-hidden="true"][inert]')].filter((e) => e.textContent.includes('#3'))
    expect(copies()).toHaveLength(1)
    expect(copies()[0]).toHaveStyle({ position: 'absolute', top: '200px' })
    // It would be found instead of the real one.
    expect(document.getElementById('order-3')).toBeNull()
    act(() => motions.filter(({ onfinish }) => onfinish).forEach(({ onfinish }) => onfinish!()))
    expect(copies()).toEqual([])
  })

  it('leaves a new card its height from the start, so it can be scrolled into view', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    const keyframes = /@keyframes card-in \{[\s\S]*?\n {2}\}/.exec(css)![0]
    expect(keyframes).toContain('translateX')
    expect(keyframes).not.toContain('grid-template-rows')
  })
})

describe('the next step', () => {
  const STATUS_6 = '/api/orders/6/status'

  it('is one button that takes the order to the next status', async () => {
    await openWith(withStatus(6, 'new'))
    for (const [text, to, status] of [
      ['Empezar a preparar', 'preparing', 'Preparando'], ['Marcar listo', 'ready', 'Listo'], ['Marcar entregado', 'delivered', 'Entregado'],
    ] as const) {
      expect(nextStep(6)).toHaveTextContent(text)
      expect(nextStep(6)).toHaveAccessibleName(`${text}: pedido #6`)
      await move(6)
      expect(sent().at(-1)).toEqual(['6/status', { to }])
      expect(card(6)).toHaveTextContent(status)
    }
    expect(sent()).toHaveLength(3)
    expect(column()).toEqual(['Terminados', '#6'])
  })

  it('is not there on a finished order', async () => {
    await openWith(withStatus(1, 'delivered'), withStatus(2, 'cancelled', { cancelReason: 'x' }), withStatus(3, 'cancelled', { undone: true }))
    expect([1, 2, 3].map(nextStep)).toEqual([null, null, null])
  })

  it('is one step for a double click', async () => {
    await openWith(...five())
    await doubleClick(nextStep(6)!)
    expect(sent()).toEqual([['6/status', { to: 'preparing' }]])
    expect(nextStep(6)).toHaveTextContent('Marcar listo')
  })

  it('moves no other order when another card is under the pointer by then', async () => {
    await openWith(...five())
    await doubleClick(nextStep(6)!, () => nextStep(7)!)
    expect(sent()).toEqual([['6/status', { to: 'preparing' }]])
  })

  it('is one step while Enter is held down', async () => {
    await openWith(...five())
    // Whether the browser goes on to click the button.
    expect(fireEvent.keyDown(nextStep(6)!, { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(nextStep(6)!, { key: 'Enter', repeat: true })).toBe(false)
  })

  it('is one step for a click and then Enter, which was meant for something else', async () => {
    await openWith(...five())
    const user = userEvent.setup()
    await user.click(nextStep(6)!)
    await settle()
    expect(document.body).toHaveFocus()
    await user.keyboard('{Enter}')
    await settle()
    expect(sent()).toEqual([['6/status', { to: 'preparing' }]])
  })

  it('keeps the focus with the keyboard, for the step after it', async () => {
    await openWith(...five())
    const user = userEvent.setup()
    nextStep(6)!.focus()
    await user.keyboard('{Enter}')
    await settle()
    expect(nextStep(6)).toHaveFocus()
    await user.keyboard('{Enter}')
    await settle()
    expect(sent()).toEqual([['6/status', { to: 'preparing' }], ['6/status', { to: 'ready' }]])
  })

  it('is busy until the answer, with the focus, and other orders can move', async () => {
    await openWith(...five())
    const answer = hold(STATUS_6, () => backend.changeOrder(6, { status: 'preparing' }))
    nextStep(6)!.focus()
    await move(6)
    expect(nextStep(6)).toHaveAttribute('aria-busy', 'true')
    expect(nextStep(6)).toBeEnabled()
    expect(card(6)).toHaveTextContent('Nuevo')
    await move(6)
    expect(sent()).toHaveLength(1)
    await move(4)
    expect(sent()).toHaveLength(2)
    expect(card(4)).toHaveTextContent('Listo')
    await answer()
    expect(card(6)).toHaveTextContent('Preparando')
    expect(nextStep(6)).toHaveAttribute('aria-busy', 'false')
    expect(nextStep(6)).toHaveFocus()
  })

  it('says that the order had already changed, and shows it as it is', async () => {
    await openWith(...five())
    backend.changeOrder(6, { status: 'ready' })
    backend.refuse('POST', STATUS_6, 409, 'order_status_changed')
    const before = loads()
    await move(6)
    expect(alert()).toHaveTextContent('El pedido #6 ya había cambiado. Revise cómo está ahora.')
    expect(loads()).toBe(before + 1)
    expect(card(6)).toHaveTextContent('Listo')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('asks who is working when nobody is', async () => {
    await openWith(...five())
    backend.access = { ...backend.access, employees: backend.access.employees.filter((e) => e.name !== 'Ana') }
    backend.refuse('POST', STATUS_6, 403, 'session_required')
    await move(6)
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    backend.accept('POST', STATUS_6)
    await chooseUser(/^Luis/)
    await move(6)
    expect(card(6)).toHaveTextContent('Preparando')
  })

  it.each([
    ['can not be sent', () => backend.unreachable('POST', STATUS_6), 'No se pudo pasar el pedido #6 a «Preparando». Si sigue como «Nuevo», intente de nuevo.'],
    ['fails', () => backend.refuse('POST', STATUS_6, 500, 'internal'), 'Ocurrió un error interno. Intente de nuevo.'],
  ])('leaves the card as it was when it %s, and can be tried again', async (_how, fail, text) => {
    await openWith(...five())
    fail()
    await move(6)
    expect(alert()).toHaveTextContent(text)
    expect(card(6)).toHaveTextContent('Nuevo')
    expect(undoButton()).not.toBeInTheDocument()
    backend.accept('POST', STATUS_6)
    await move(6)
    expect(card(6)).toHaveTextContent('Preparando')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not ask to repeat a move that was saved when only its answer was lost', async () => {
    await openWith(...five())
    backend.answer('POST', STATUS_6, () => {
      backend.changeOrder(6, { status: 'preparing' })
      return Promise.reject(new TypeError('Failed to fetch'))
    })
    await move(6)
    await ordersChanged()
    // Its button is already the one of the following step.
    expect(nextStep(6)).toHaveTextContent('Marcar listo')
    expect(alert()).toHaveTextContent('Si sigue como «Nuevo», intente de nuevo.')
  })
})

describe('undoing a move', () => {
  const UNDO_6 = '/api/orders/6/status/undo'
  const fakeTime = () =>
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  async function undoMove() {
    fireEvent.click(undoButton()!)
    await settle()
  }

  it('is offered for 5 seconds, with the seconds when there is no motion', async () => {
    await openWith(...five())
    fakeTime()
    await move(6)
    expect(said()).toEqual(['Pedido #6: Preparando'])
    expect(undoButton()).toHaveTextContent('Deshacer(5)')
    pass(4999)
    expect(undoButton()).toHaveTextContent('Deshacer(1)')
    pass(1)
    expect(undoButton()).not.toBeInTheDocument()
    expect(said()).toEqual([])
  })

  it('counts down with a bar that takes 5 seconds when there is motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    await openWith(...five())
    await move(6)
    expect(undoButton()).toHaveTextContent(/^Deshacer$/)
    expect(document.querySelector<HTMLElement>('.animate-countdown')!.style.animationDuration).toBe('5000ms')
  })

  it('takes the order back, where it can be edited again', async () => {
    await openWith(...five())
    await move(6)
    expect(editButton(6)).not.toBeInTheDocument()
    await undoMove()
    expect(sent().at(-1)).toEqual(['6/status/undo', { from: 'preparing' }])
    expect(cardNumbers()).toEqual(['#3', '#6', '#7', '#4', '#5'])
    expect(card(6)).toHaveTextContent('Nuevo')
    expect(editButton(6)).toBeEnabled()
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('takes an order marked as delivered back to the queue', async () => {
    await openWith(...five())
    await move(3)
    expect(column().slice(-2)).toEqual(['Terminados', '#3'])
    await undoMove()
    expect(column()).toEqual(['#3', '#6', '#7', '#4', '#5'])
  })

  it('is only for the last move, which gets its own 5 seconds', async () => {
    await openWith(...five())
    fakeTime()
    await move(6)
    pass(2000)
    await move(4)
    expect(said()).toEqual(['Pedido #4: Listo'])
    expect(undoButton()).toHaveTextContent('Deshacer(5)')
    pass(4999)
    await undoMove()
    expect(sent().at(-1)).toEqual(['4/status/undo', { from: 'ready' }])
  })

  it('is offered next to the undo of a registration and of an emptied bar', async () => {
    await openWith(...five())
    tap('Silpancho')
    nameCustomer('Carla')
    await register()
    tap('Api')
    click('Vaciar')
    await move(6)
    expect(said()).toEqual(['Pedido #6: Preparando' + 'Pedido vaciado' + 'Pedido #8 de Carla registrado'])
    expect(screen.getAllByRole('button', { name: /^Deshacer/ })).toHaveLength(3)
    // Each one undoes its own.
    fireEvent.click(screen.getAllByRole('button', { name: 'Deshacer' })[0]!)
    await settle()
    expect(card(6)).toHaveTextContent('Nuevo')
    expect(barLines()).toEqual([])
    click('Deshacer pedido')
    await settle()
    expect(card(8)).toHaveTextContent('Deshecho al registrar')
    expect(barLines()).toEqual(['1× Silpancho'])
  })

  it('goes away when another window changes the order', async () => {
    await openWith(...five())
    await move(6)
    backend.changeOrder(6, { status: 'ready' })
    await ordersChanged()
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('goes away when someone leaves the order view', async () => {
    await openWith(...five())
    await move(6)
    await openManage()
    expect(undoButton()).not.toBeInTheDocument()
    click('Volver a pedidos')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('is not offered when the answer arrives in Administrar, which only says it', async () => {
    await openWith(...five())
    const answer = hold('/api/orders/6/status', () => backend.changeOrder(6, { status: 'preparing' }))
    await move(6)
    await openManage()
    await answer()
    expect(said()).toContain('Pedido #6: Preparando')
    click('Volver a pedidos')
    expect(undoButton()).not.toBeInTheDocument()
  })

  it.each([
    ['is refused', () => backend.refuse('POST', UNDO_6, 409, 'order_status_changed'), 'El pedido #6 ya había cambiado.', false],
    ['is late', () => backend.refuse('POST', UNDO_6, 409, 'order_undo_expired'), 'Ya pasó el tiempo para deshacerlo.', false],
    ['can not be sent', () => backend.unreachable('POST', UNDO_6), 'No se pudo deshacer. Revise si el pedido #6 sigue como «Preparando».', true],
    ['fails', () => backend.refuse('POST', UNDO_6, 500, 'internal'), 'Ocurrió un error interno', true],
  ])('changes nothing when it %s', async (_how, fail, text, again) => {
    await openWith(...five())
    await move(6)
    fail()
    await undoMove()
    expect(alert()).toHaveTextContent(text)
    expect(card(6)).toHaveTextContent('Preparando')
    expect(undoButton() !== null).toBe(again)
    if (!again) return
    backend.accept('POST', UNDO_6)
    await undoMove()
    expect(card(6)).toHaveTextContent('Nuevo')
  })

  it('is offered for 5 more seconds after it failed, and never past the 30 of the backend', async () => {
    await openWith(...five())
    fakeTime()
    await move(6)
    backend.unreachable('POST', UNDO_6)
    for (const left of ['(5)', '(5)', '(5)', '(5)', '(5)', '(5)', '(2)']) {
      pass(4000)
      await undoMove()
      expect(undoButton()).toHaveTextContent(left)
    }
    pass(2000)
    expect(undoButton()).not.toBeInTheDocument()
  })

  it('is one request, and keeps the order from moving on meanwhile', async () => {
    await openWith(...five())
    await move(6)
    const answer = hold(UNDO_6, () => backend.changeOrder(6, { status: 'new' }))
    await undoMove()
    expect(undoButton()).toBeDisabled()
    await move(6)
    expect(sent()).toHaveLength(2)
    // The undo of a newer move stays when this one ends.
    await move(4)
    await answer()
    expect(card(6)).toHaveTextContent('Nuevo')
    expect(said()).toEqual(['Pedido #4: Listo'])
  })
})

describe('an order that is being edited', () => {
  const steps = () => [6, 7].map((number) => (nextStep(number) as HTMLButtonElement).disabled)

  it('can not move on until its changes are discarded', async () => {
    await openWith(...five())
    fireEvent.click(editButton(7)!)
    tap('Api')
    expect(steps()).toEqual([false, true])
    fireEvent.click(nextStep(7)!)
    await move(6)
    expect(sent()).toEqual([['6/status', { to: 'preparing' }]])
    click('Descartar')
    expect(steps()).toEqual([false, false])
    await move(7)
    expect(card(7)).toHaveTextContent('Preparando')
  })

  it('can move on once they are saved, and not while they are', async () => {
    await openWith(...five())
    fireEvent.click(editButton(7)!)
    tap('Api')
    let answer = () => {}
    backend.answer('PUT', '/api/orders/7', () => new Promise((resolve) => {
      answer = () => resolve(json(200, withStatus(7, 'new', { version: 2 })))
    }))
    fireEvent.click(button(/^Guardar cambios/))
    expect(steps()).toEqual([false, true])
    answer()
    await settle()
    expect(steps()).toEqual([false, false])
  })

  it('can not move on while it is set aside either', async () => {
    await openWith(...five())
    tap('Silpancho')
    nameCustomer('Carla')
    await register()
    fireEvent.click(editButton(7)!)
    click('Deshacer pedido')
    await settle()
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(steps()).toEqual([false, true])
  })
})

const later = () => act(() => new Promise((resolve) => setTimeout(resolve)))
const keyboard = (keys: string) => userEvent.setup().keyboard(keys)
const moreButton = (number: number) =>
  inCard(number).queryByRole('button', { name: `Más opciones del pedido #${number}`, hidden: true })
const menu = () => screen.queryByRole('menu')
async function openMenu(number: number) {
  await userEvent.setup().click(moreButton(number)!)
}

describe('the menu of a card', () => {
  it.each([
    ['ready', {}, ['Ver ticket', 'Anular pedido']],
    ['preparing', {}, ['Ver ticket', 'Anular pedido']],
    ['new', {}, ['Ver ticket', 'Anular pedido']],
    ['delivered', {}, ['Ver ticket']],
    ['cancelled', { cancelReason: 'El cliente se fue' }, ['Ver ticket']],
    ['cancelled', { undone: true }, ['Ver ticket']],
  ] satisfies [OrderStatus, Partial<Order>, string[]][])('has on an order that is %s %o: %j', async (status, changes, entries) => {
    await openWith(withStatus(6, status, changes), withStatus(7, 'new'))
    await openMenu(6)
    expect(screen.getAllByRole('menuitem').map((entry) => entry.textContent)).toEqual(entries)
  })

  it('is quieter on the small card of a finished order', async () => {
    await openWith(withStatus(6, 'new'), withStatus(8, 'delivered'))
    expect([6, 8].map((number) => moreButton(number)!.dataset.variant)).toEqual(['outline', 'ghost'])
  })

  it('opens the ticket of its order, also of a finished one', async () => {
    await openWith(withStatus(6, 'new'), withStatus(8, 'delivered'))
    for (const number of [6, 8]) {
      await openMenu(number)
      fireEvent.click(screen.getByRole('menuitem', { name: 'Ver ticket' }))
      await later()
      expect(front()).toHaveTextContent(`Ticket del pedido #${number}`)
      expect(front()).toHaveTextContent(`Cliente: Cliente ${number}`)
      click('Cerrar')
      await later()
      expect(moreButton(number)).toHaveFocus()
    }
    expect(sent()).toEqual([])
  })

  it('opens with a click, and closes with another one outside', async () => {
    await openWith(...five())
    await openMenu(6)
    expect(menu()).toHaveTextContent(/^Ver ticketAnular pedido$/)
    fireEvent.pointerDown(document.body)
    await later()
    expect(menu()).not.toBeInTheDocument()
    expect(sent()).toEqual([])
  })

  it('stays open with a double click', async () => {
    await openWith(...five())
    await userEvent.setup().dblClick(moreButton(6)!)
    await later()
    expect(menu()).toHaveTextContent(/^Ver ticketAnular pedido$/)
    expect(sent()).toEqual([])
  })

  it('closes with another click on its button, which keeps the focus', async () => {
    await openWith(...five())
    await openMenu(6)
    await openMenu(6)
    await later()
    expect(menu()).not.toBeInTheDocument()
    expect(moreButton(6)).toHaveFocus()
    // And opens again.
    await openMenu(6)
    expect(menu()).toBeInTheDocument()
  })

  it('goes to the card whose button is clicked', async () => {
    await openWith(...five())
    await openMenu(6)
    await openMenu(7)
    await later()
    expect(screen.getAllByRole('menu')).toHaveLength(1)
    expect(moreButton(6)).toHaveAttribute('aria-expanded', 'false')
    expect(moreButton(7)).toHaveAttribute('aria-expanded', 'true')
  })

  it('does not open by only pressing its button, as a finger that scrolls does', async () => {
    await openWith(...five())
    fireEvent.pointerDown(moreButton(6)!, { button: 0, pointerType: 'touch' })
    fireEvent.pointerCancel(moreButton(6)!, { pointerType: 'touch' })
    await later()
    expect(menu()).not.toBeInTheDocument()
  })

  it('works with the keyboard, and gives the focus back with Esc', async () => {
    await openWith(...five())
    moreButton(6)!.focus()
    await keyboard('{Enter}')
    expect(menu()).toBeInTheDocument()
    await keyboard('{Escape}')
    await later()
    expect(menu()).not.toBeInTheDocument()
    expect(moreButton(6)).toHaveFocus()
    await keyboard('{ArrowDown}{Enter}')
    await later()
    expect(front()).toHaveTextContent('Ticket del pedido #6')
    await keyboard('{Escape}')
    await later()
    expect(moreButton(6)).toHaveFocus()
    await keyboard('{Enter}{ArrowDown}{Enter}')
    await later()
    expect(front()).toHaveTextContent('Anular el pedido #6')
  })

  it('takes the letters typed in it, and Esc does not clear the search behind it', async () => {
    await openWith(...five())
    await keyboard('sil')
    expect(search()).toHaveValue('sil')
    await openMenu(6)
    await keyboard('lim')
    expect(search()).toHaveValue('sil')
    await keyboard('{Escape}')
    expect(search()).toHaveValue('sil')
    await later()
    // Closed, it is a button like any other.
    await keyboard('x')
    expect(search()).toHaveValue('silx')
  })

  it('can not be opened while the order is being edited', async () => {
    await openWith(...five())
    fireEvent.click(editButton(7)!)
    expect(moreButton(7)).toBeDisabled()
    expect(moreButton(6)).toBeEnabled()
    click('Descartar')
    expect(moreButton(7)).toBeEnabled()
  })
})

describe('cancelling an order', () => {
  const CANCEL_7 = '/api/orders/7/cancel'
  const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
  const reason = () => inFront().getByLabelText<HTMLInputElement>('Motivo')
  const cancelButton = () => inFront().getByRole<HTMLButtonElement>('button', { name: 'Anular pedido' })
  async function openCancel(number: number) {
    await openMenu(number)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Anular pedido' }))
    await later()
  }
  async function confirm() {
    fireEvent.click(cancelButton())
    await later()
  }

  it('shows the order, takes a suggested reason, and needs no PIN', async () => {
    await openWith(...five())
    await openCancel(7)
    expect(inFront().getByRole('heading', { name: 'Anular el pedido #7' })).toBeInTheDocument()
    expect(front()).toHaveTextContent(
      'Un pedido anulado no se puede recuperar. Su número no se vuelve a usar. El ticket queda como anulado.',
    )
    expect(inFront().getByRole('article')).toHaveTextContent('Cliente 7')
    expect(inFront().getByRole('article').querySelector('button')).toBeNull()
    expect(reason()).toHaveFocus()
    // Above the order, which can be long.
    expect(reason().compareDocumentPosition(inFront().getByRole('article'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    click('El cliente se fue')
    expect(reason()).toHaveValue('El cliente se fue')
    expect(button('El cliente se fue')).toHaveAttribute('aria-pressed', 'true')
    await confirm()
    expect(sent()).toEqual([['7/cancel', { reason: 'El cliente se fue' }]])
    expect(dialogs()).toHaveLength(0)
    expect(said()).toEqual(['Pedido #7 anulado'])
    expect(column().slice(-2)).toEqual(['Terminados', '#7'])
    expect(card(7)).toHaveTextContent('AnuladoMotivo: El cliente se fue')
    await later()
    expect(moreButton(7)).toHaveFocus()
    await keyboard('sil')
    expect(search()).toHaveValue('sil')
  })

  it('does not scroll the queue down to where the order went', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    await openWith(...five())
    await openCancel(7)
    click('Pedido repetido')
    focus.mockClear()
    await confirm()
    await later()
    const button = focus.mock.instances.indexOf(moreButton(7)!)
    expect(focus.mock.calls[button]).toEqual([{ preventScroll: true }])
  })

  it('offers four reasons, and each one takes the place of the other', async () => {
    await openWith(...five())
    await openCancel(7)
    for (const text of ['El cliente se fue', 'Pedido repetido', 'Error al registrar', 'Cambió de pedido']) {
      click(text)
      expect(reason()).toHaveValue(text)
    }
    click('Cambió de pedido')
    expect(reason()).toHaveValue('')
  })

  it('lets a suggestion be completed', async () => {
    await openWith(...five())
    await openCancel(7)
    click('Pedido repetido')
    await userEvent.setup().type(reason(), ' del #6{Enter}')
    await later()
    expect(sent()).toEqual([['7/cancel', { reason: 'Pedido repetido del #6' }]])
  })

  it('takes any other reason, without the spaces around it', async () => {
    await openWith(...five())
    await openCancel(7)
    type('Motivo', '  Se cortó la luz ')
    await confirm()
    expect(sent()).toEqual([['7/cancel', { reason: 'Se cortó la luz' }]])
  })

  it.each(['', '   '])('asks for a reason when it is «%s»', async (text) => {
    await openWith(...five())
    await openCancel(7)
    type('Motivo', text)
    await confirm()
    expect(sent()).toEqual([])
    expect(reason()).toHaveAccessibleDescription('Elija o escriba un motivo')
    expect(reason()).toHaveFocus()
    click('Pedido repetido')
    expect(front()).not.toHaveTextContent('Elija o escriba un motivo')
  })

  it('has room for 80 characters', async () => {
    await openWith(...five())
    await openCancel(7)
    await userEvent.setup().type(reason(), 'x'.repeat(85))
    expect(reason().value).toHaveLength(80)
  })

  it.each([
    ['Volver', () => click('Volver')],
    ['Esc', () => press('Escape')],
  ])('leaves the order as it was with %s, and gives the focus back', async (_how, leave) => {
    await openWith(...five())
    await openCancel(7)
    click('Pedido repetido')
    await leave()
    await later()
    expect(dialogs()).toHaveLength(0)
    expect(sent()).toEqual([])
    expect(card(7)).toHaveTextContent('Nuevo')
    expect(moreButton(7)).toHaveFocus()
  })

  it('stays open with a click outside', async () => {
    await openWith(...five())
    await openCancel(7)
    const outside = document.querySelector('[data-slot="dialog-overlay"]')!
    fireEvent.pointerDown(outside)
    fireEvent.pointerUp(outside)
    fireEvent.click(outside, { detail: 1 })
    await later()
    expect(dialogs()).toHaveLength(1)
  })

  it('sends one request for a double click, which touches nothing behind it', async () => {
    await openWith(...five())
    await openCancel(7)
    click('Pedido repetido')
    const answer = hold(CANCEL_7, () => backend.finish(7, { status: 'cancelled', cancelReason: 'Pedido repetido' }))
    fireEvent.click(cancelButton())
    expect(cancelButton()).toBeDisabled()
    fireEvent.submit(cancelButton().form!)
    await answer()
    expect(sent()).toHaveLength(1)

    await openCancel(6)
    click('Pedido repetido')
    await doubleClick(cancelButton(), () => tile('Silpancho'))
    expect(card(6)).toHaveTextContent('Anulado')
    expect(barLines()).toEqual([])
  })

  it('keeps the reason and says why when it can not be sent', async () => {
    await openWith(...five())
    await openCancel(7)
    type('Motivo', 'Se cortó la luz')
    backend.unreachable('POST', CANCEL_7)
    await confirm()
    expect(inFront().getByRole('alert')).toHaveTextContent(
      'No se pudo anular el pedido #7. El motivo sigue aquí: pulse «Anular pedido» otra vez.',
    )
    expect(reason()).toHaveValue('Se cortó la luz')
    expect(card(7)).toHaveTextContent('Nuevo')
    backend.accept('POST', CANCEL_7)
    await confirm()
    expect(card(7)).toHaveTextContent('Motivo: Se cortó la luz')
  })

  it('says it outside the part that scrolls, where a long order would hide it', async () => {
    await openWith(...five())
    await openCancel(7)
    click('Pedido repetido')
    backend.unreachable('POST', CANCEL_7)
    await confirm()
    const scrolls = reason().closest('.overflow-y-auto')
    expect(scrolls).toContainElement(inFront().getByRole('article'))
    expect(scrolls).not.toContainElement(inFront().getByRole('alert'))
  })

  it('says that the order had already changed, and closes', async () => {
    await openWith(...five())
    await openCancel(3)
    click('Pedido repetido')
    backend.finish(3, { status: 'delivered' })
    backend.refuse('POST', '/api/orders/3/cancel', 409, 'order_status_changed')
    await confirm()
    expect(dialogs()).toHaveLength(0)
    expect(alert()).toHaveTextContent('El pedido #3 ya había cambiado. Revise cómo está ahora.')
    expect(card(3)).toHaveTextContent('Entregado')
  })

  it('takes away the undo of the last move of that order', async () => {
    await openWith(...five())
    await move(7)
    await openCancel(7)
    click('Pedido repetido')
    await confirm()
    expect(undoButton()).not.toBeInTheDocument()
  })
})
