import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionProvider } from '@/components/ConnectionProvider'
import { createApi } from '@/lib/api'
import { EventClient } from '@/lib/events'
import type { Order } from '@/lib/orders'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, bar, barLines, card, cardNumbers, dishes, highlighted, inCard, nameCustomer, openCounter, register, said, search,
  tap, today,
} from '@/test/orderView'
import { click, inFront, reduceMotion, settle } from '@/test/renderApp'
import { useOrderSearch } from './useOrderSearch'

const SEARCH = '/api/orders/search'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(2, { customerName: 'Elena' }), sampleOrder(1, { customerName: 'Carla' })])
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The texts that were searched. */
const searched = () => backend.calls.filter((c) => c.path === SEARCH).map((c) => c.text)

describe('useOrderSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  function searching() {
    const api = createApi('http://127.0.0.1:4000', 'secret')
    const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
    const hook = renderHook(({ text }) => useOrderSearch(text), {
      initialProps: { text: '' },
      wrapper: ({ children }) => <ConnectionProvider api={api} client={client}>{children}</ConnectionProvider>,
    })
    act(() => FakeSocket.latest().open())
    return {
      hook,
      /** Types a text, and waits as many milliseconds. */
      async type(text: string, ms = 150) {
        hook.rerender({ text })
        act(() => void vi.advanceTimersByTime(ms))
        await settle()
      },
      numbers: () => hook.result.current.results?.orders.map((order) => order.number),
    }
  }

  /** Answers each search only when told to. */
  function heldSearches() {
    const answers: ((orders: Order[]) => Promise<void>)[] = []
    backend.answer('GET', SEARCH, () => new Promise((resolve) => {
      answers.push(async (orders) => {
        resolve(json(200, { orders, more: false }))
        await settle()
      })
    }))
    return answers
  }
  const receive = async (type: string) => {
    act(() => FakeSocket.latest().receive({ seq: 1, type }))
    await settle()
  }

  it('asks once after several characters, and not without text', async () => {
    const { type, numbers } = searching()
    await type('', 1000)
    await type('   ', 1000)
    expect(searched()).toEqual([])
    await type('e', 100)
    await type('el', 149)
    await type('ele', 149)
    expect(searched()).toEqual([])
    expect(numbers()).toBeUndefined()
    await type(' ele ')
    expect(searched()).toEqual(['ele'])
    expect(numbers()).toEqual([2])
  })

  it('sends every character as it was typed', async () => {
    const { type } = searching()
    await type('#12&a=ñ %')
    expect(searched()).toEqual(['#12&a=ñ %'])
  })

  it('keeps the last results until the next ones arrive', async () => {
    const { type, numbers } = searching()
    await type('elena')
    const answers = heldSearches()
    await type('carla')
    expect(numbers()).toEqual([2])
    await answers[0]!([sampleOrder(1)])
    expect(numbers()).toEqual([1])
  })

  it('drops the answer to an older text', async () => {
    const answers = heldSearches()
    const { type, numbers } = searching()
    await type('elena')
    await type('carla')
    await answers[1]!([sampleOrder(1)])
    await answers[0]!([sampleOrder(2)])
    expect(numbers()).toEqual([1])
  })

  it('has nothing left of the search before once the text is cleared', async () => {
    const answers = heldSearches()
    const { type, numbers } = searching()
    await type('elena')
    await answers[0]!([sampleOrder(2)])
    await type('elen')
    await type('')
    expect(numbers()).toBeUndefined()
    await answers[1]!([sampleOrder(2)])
    await type('c', 10)
    expect(numbers()).toBeUndefined()
  })

  it.each(['orders.changed', 'access.changed', 'business_day.changed'])('asks again on %s', async (event) => {
    const { type, numbers } = searching()
    await receive(event)
    expect(searched()).toEqual([])
    await type('elena')
    backend.older = [sampleOrder(9, { customerName: 'Elena Paz' })]
    await receive(event)
    expect(searched()).toEqual(['elena', 'elena'])
    expect(numbers()).toEqual([2, 9])
    await receive('menu.changed')
    expect(searched()).toHaveLength(2)
  })

  it('asks again after a reconnection', async () => {
    const { type } = searching()
    await type('elena')
    await receive('resync')
    expect(searched()).toEqual(['elena', 'elena'])
  })

  it('says that it failed, which is not the same as finding nothing', async () => {
    const { hook, type, numbers } = searching()
    backend.unreachable('GET', SEARCH)
    await type('elena')
    expect(hook.result.current).toMatchObject({ failed: true, results: undefined })
    backend.accept('GET', SEARCH)
    act(() => hook.result.current.reload())
    await settle()
    expect(hook.result.current.failed).toBe(false)
    expect(numbers()).toEqual([2])
    await type('marta')
    expect(hook.result.current).toMatchObject({ failed: false, results: { orders: [], more: false } })
  })

  it('forgets a failure with the next text that works', async () => {
    const { hook, type, numbers } = searching()
    backend.unreachable('GET', SEARCH)
    await type('elena')
    backend.accept('GET', SEARCH)
    await type('carla')
    expect(hook.result.current.failed).toBe(false)
    expect(numbers()).toEqual([1])
  })

  it('keeps the results when asking for the same text again fails', async () => {
    const { hook, type, numbers } = searching()
    await type('elena')
    backend.unreachable('GET', SEARCH)
    await receive('orders.changed')
    expect(hook.result.current.failed).toBe(false)
    expect(numbers()).toEqual([2])
  })

  it('shows a change made from a result, also when an older answer arrives later', async () => {
    const { hook, type } = searching()
    const statuses = () => hook.result.current.results?.orders.map((order) => order.status)
    await type('elena')
    const answers = heldSearches()
    await receive('orders.changed')
    act(() => hook.result.current.show(sampleOrder(2, { status: 'preparing' })))
    expect(statuses()).toEqual(['preparing'])
    await answers[0]!([sampleOrder(2)])
    expect(statuses()).toEqual(['preparing'])
    // One that isn't among them is not added.
    act(() => hook.result.current.show(sampleOrder(7)))
    expect(statuses()).toEqual(['preparing'])
  })
})

describe('the search of Pedidos de hoy', () => {
  const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
  const field = () => today().getByRole<HTMLInputElement>('textbox', { name: 'Buscar por nombre o número', hidden: true })
  const write = (text: string) => fireEvent.change(field(), { target: { value: text } })
  const pass = async (ms: number) => {
    act(() => void vi.advanceTimersByTime(ms))
    await settle()
  }
  /** Types in the field, and lets the answer arrive. */
  async function find(text: string) {
    write(text)
    await pass(150)
  }
  /** Of *Doña Elena*, delivered on another day. */
  const old = (n: number, businessDay: string, changes: Partial<Order> = {}) =>
    sampleOrder(n, { businessDay, customerName: 'Doña Elena', createdAt: minutesAgo(24 * 60), status: 'delivered', ...changes })

  beforeEach(async () => {
    // The year is only said when it isn't this one.
    const noon = new Date(2026, 11, 20, 12)
    vi.useFakeTimers({ toFake: ['Date'], now: noon })
    reduceMotion()
    backend.orders = orderList([
      sampleOrder(30, { number: 13, customerName: 'Luis', status: 'preparing' }),
      sampleOrder(29, { number: 12, customerName: 'Carla' }),
    ])
    backend.older = [
      old(20, '2026-12-19', { number: 12 }),
      old(10, '2026-12-18', { number: 57, customerName: 'Rosa', status: 'ready' }),
      old(9, '2025-12-18', { number: 12, customerName: 'Marta' }),
    ]
    await openCounter(backend)
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: noon })
  })

  it('finds a number of today and of other days, which say their date', async () => {
    await find('12')
    expect(cardNumbers()).toEqual(['#12', '#12', '#12'])
    const cards = today().getAllByRole('article').map((article) => article.textContent)
    expect(cards[0]).toMatch(/^#12Carla/)
    expect(cards[1]).toMatch(/^#12· 19 dicDoña Elena/)
    expect(cards[2]).toMatch(/^#12· 18 dic 2025Marta/)
  })

  it('finds a name, with the dishes of an order that finished, and marks none as the next', async () => {
    await find('elena')
    expect(cardNumbers()).toEqual(['#12'])
    for (const text of ['Entregado', '1×Silpancho', 'por Ana']) expect(card(12)).toHaveTextContent(text)
    await find('carla')
    expect(cardNumbers()).toEqual(['#12'])
    expect(today().queryByText('Siguiente')).not.toBeInTheDocument()
    expect(today().queryByText('Terminados')).not.toBeInTheDocument()
  })

  it('has its own heading, without how many are in progress', async () => {
    const heading = () => today().getByRole('heading', { level: 2, hidden: true }).textContent
    expect(heading()).toBe('Pedidos de hoy')
    await find('elena')
    expect(heading()).toBe('Resultados')
    expect(today().queryByText(/en curso/)).not.toBeInTheDocument()
    write('')
    expect(heading()).toBe('Pedidos de hoy')
    expect(today().getByText('2 en curso')).toBeInTheDocument()
  })

  it('says why an order was cancelled, and shows an undone one smaller', async () => {
    backend.older = [
      old(8, '2026-12-19', { number: 8, status: 'cancelled', cancelReason: 'Pedido repetido' }),
      old(7, '2026-12-19', { number: 7, status: 'cancelled', undone: true }),
    ]
    await find('elena')
    for (const text of ['Anulado', '1×Silpancho', 'Motivo: Pedido repetido']) expect(card(8)).toHaveTextContent(text)
    expect(card(7)).toHaveTextContent(/^#7· 19 dicDoña ElenaAnuladoDeshecho al registrar$/)
    const more = (number: number) => inCard(number).getByRole('button', { name: /^Más opciones/, hidden: true })
    expect([8, 7].map((number) => more(number).dataset.variant)).toEqual(['outline', 'ghost'])
  })

  it('starts at the top for each text, wherever the list was scrolled to', async () => {
    const scroller = () => today().getAllByRole('list')[0]!.parentElement!.parentElement!
    scroller().scrollTop = 300
    await find('1')
    expect(scroller().scrollTop).toBe(0)
    scroller().scrollTop = 200
    // News about the same text leave it where it is.
    await announce('orders.changed')
    expect(scroller().scrollTop).toBe(200)
    await find('12')
    expect(scroller().scrollTop).toBe(0)
    scroller().scrollTop = 100
    write('')
    expect(scroller().scrollTop).toBe(0)
  })

  it('keeps the queue in view until the first answer', async () => {
    write('elena')
    await pass(100)
    expect(cardNumbers()).toEqual(['#12', '#13'])
    await pass(50)
    expect(cardNumbers()).toEqual(['#12'])
  })

  it('brings the queue back when the field is empty', async () => {
    await find('elena')
    write(' ')
    expect(cardNumbers()).toEqual(['#12', '#13'])
    expect(today().getByText('Siguiente')).toBeInTheDocument()
  })

  it('moves and cancels an order of another day, which stays among the results', async () => {
    await find('rosa')
    fireEvent.click(inCard(57).getByRole('button', { name: /^Marcar entregado/ }))
    await settle()
    expect(card(57)).toHaveTextContent('Entregado')
    expect(said()).toEqual(['Pedido #57 · 18 dic: Entregado'])
    click('Deshacer')
    await settle()
    expect(card(57)).toHaveTextContent('Listo')

    fireEvent.keyDown(inCard(57).getByRole('button', { name: /^Más opciones/ }), { key: 'Enter' })
    fireEvent.click(screen.getByRole('menuitem', { name: 'Anular pedido' }))
    expect(inFront().getByRole('heading', { name: 'Anular el pedido #57 · 18 dic' })).toBeInTheDocument()
    expect(inFront().getByRole('article')).toHaveTextContent(/^#57· 18 dicRosa/)
    click('El cliente se fue')
    click('Anular pedido')
    await settle()
    expect(said()).toEqual(['Pedido #57 · 18 dic anulado'])
    await pass(500)
    expect(card(57)).toHaveTextContent('Motivo: El cliente se fue')
    expect(field()).toHaveValue('rosa')
    // Nor is it now one of today's.
    write('')
    expect(cardNumbers()).toEqual(['#12', '#13'])
  })

  it('says the date of an order of another day in its buttons and errors too', async () => {
    await find('12')
    const steps = () => today().getAllByRole('button', { name: /^(Empezar|Marcar)/, hidden: true })
    expect(steps().map((step) => step.getAttribute('aria-label'))).toEqual(['Empezar a preparar: pedido #12'])
    await find('rosa')
    expect(steps()[0]).toHaveAccessibleName('Marcar entregado: pedido #57 · 18 dic')
    expect(inCard(57).getByRole('button', { name: 'Más opciones del pedido #57 · 18 dic' })).toBeInTheDocument()
    backend.unreachable('POST', '/api/orders/10/status')
    fireEvent.click(steps()[0]!)
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudo pasar el pedido #57 · 18 dic a «Entregado». Si sigue como «Listo», intente de nuevo.',
    )
  })

  describe('editing an order of another day', () => {
    /** Finds #57, still new, begins to change it, and leaves the search. */
    async function editRosa() {
      await find('rosa')
      fireEvent.click(inCard(57).getByRole('button', { name: /^Editar/ }))
      await settle()
      write('')
    }
    const conflict = () => bar().queryByRole('alert')?.textContent
    const canSave = () => bar().queryByRole('button', { name: /^Guardar cambios/ }) !== null

    beforeEach(() => {
      backend.changeOrder(10, { status: 'new' })
    })

    it.each([
      ['moves on', { status: 'preparing' }, 'El pedido #57 ya no se puede cambiar. Estos cambios no se guardaron.'],
      ['is edited', { version: 2 }, 'El pedido #57 cambió mientras lo editaba. Estos cambios ya no se pueden guardar.'],
    ] satisfies [string, Partial<Order>, string][])('can only be discarded when it %s in another window', async (_how, changes, text) => {
      await editRosa()
      tap('Api')
      expect([conflict(), canSave()]).toEqual([undefined, true])
      backend.changeOrder(10, changes)
      await announce('orders.changed')
      expect([conflict(), canSave()]).toEqual([text, false])
      expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
    })

    it('can be saved again once the move is undone', async () => {
      await editRosa()
      backend.changeOrder(10, { status: 'preparing' })
      await announce('orders.changed')
      expect(canSave()).toBe(false)
      backend.changeOrder(10, { status: 'new' })
      await announce('orders.changed')
      expect([conflict(), canSave()]).toEqual([undefined, true])
      tap('Api')
      await register()
      expect(said()).toEqual(['Cambios del pedido #57 guardados'])
    })

    it('does not begin with what was known of it in an earlier edit', async () => {
      await editRosa()
      backend.changeOrder(10, { status: 'preparing' })
      await announce('orders.changed')
      click('Descartar')
      backend.changeOrder(10, { status: 'new' })
      backend.unreachable('GET', '/api/orders/10')
      await editRosa()
      expect([conflict(), canSave()]).toEqual([undefined, true])
    })
  })

  it('says that nothing was found, and for what', async () => {
    await find('zoila')
    expect(today().getByText('Ningún pedido coincide con «zoila».')).toBeInTheDocument()
    expect(cardNumbers()).toEqual([])
    await find('carla')
    expect(today().queryByText(/^Ningún pedido coincide/)).not.toBeInTheDocument()
  })

  it('says that there are more than it shows', async () => {
    await find('elena')
    const more = () => today().queryByText('Hay más pedidos. Escriba más del nombre para encontrarlos.')
    expect(more()).not.toBeInTheDocument()
    backend.answer('GET', SEARCH, () => json(200, { orders: [sampleOrder(1)], more: true }))
    await find('e')
    expect(more()).toBeInTheDocument()
  })

  it('says that it failed, not that nothing was found, and tries again', async () => {
    backend.unreachable('GET', SEARCH)
    await find('elena')
    expect(today().getByRole('alert')).toHaveTextContent('No se pudieron buscar los pedidos.')
    expect(today().queryByText(/^Ningún pedido coincide/)).not.toBeInTheDocument()
    expect(cardNumbers()).toEqual([])
    // While it tries again the message goes away, so a second failure shows.
    let fail = () => {}
    backend.answer('GET', SEARCH, () => new Promise((_, reject) => {
      fail = () => reject(new TypeError('Failed to fetch'))
    }))
    click('Reintentar')
    expect(today().queryByRole('alert')).not.toBeInTheDocument()
    fail()
    await settle()
    expect(today().getByRole('alert')).toBeInTheDocument()
    backend.accept('GET', SEARCH)
    click('Reintentar')
    await settle()
    expect(cardNumbers()).toEqual(['#12'])
    expect(today().queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps what is typed in it out of the dishes, until Esc', async () => {
    // user-event waits for real time.
    vi.useRealTimers()
    const before = dishes()
    field().focus()
    const user = userEvent.setup()
    await user.keyboard('lim')
    expect([field().value, search().value]).toEqual(['lim', ''])
    expect(dishes()).toEqual(before)
    await waitFor(() => expect(today().getByText(/^Ningún pedido coincide/)).toBeInTheDocument())
    await user.keyboard('{Escape}')
    expect(field()).toHaveValue('')
    expect(cardNumbers()).toEqual(['#12', '#13'])
    await user.keyboard('lim')
    expect([field().value, search().value]).toEqual(['', 'lim'])
    expect(dishes()).toEqual(['Limonada'])
  })

  it('leaves the search of the dishes as it was with Esc', async () => {
    vi.useRealTimers()
    fireEvent.change(search(), { target: { value: 'lim' } })
    field().focus()
    await userEvent.setup().keyboard('elena{Escape}')
    expect([field().value, search().value]).toEqual(['', 'lim'])
  })

  it('can be left with its button, and the next letter searches the dishes', async () => {
    const leave = () => today().queryByRole('button', { name: 'Borrar búsqueda' })
    expect(leave()).not.toBeInTheDocument()
    await find('elena')
    vi.useRealTimers()
    const user = userEvent.setup()
    await user.click(leave()!)
    expect(field()).toHaveValue('')
    expect(leave()).not.toBeInTheDocument()
    expect(cardNumbers()).toEqual(['#12', '#13'])
    await user.keyboard('lim')
    expect([field().value, search().value]).toEqual(['', 'lim'])
  })

  it('can be left with Esc from one of its results, but not from the search of the dishes', async () => {
    await find('rosa')
    vi.useRealTimers()
    const user = userEvent.setup()
    fireEvent.change(search(), { target: { value: 'lim' } })
    search().focus()
    await user.keyboard('{Escape}')
    expect([field().value, search().value]).toEqual(['rosa', ''])
    inCard(57).getByRole('button', { name: /^Marcar entregado/ }).focus()
    await user.keyboard('{Escape}')
    expect(field()).toHaveValue('')
    expect(cardNumbers()).toEqual(['#12', '#13'])
  })

  describe('and a new order', () => {
    async function registerElena() {
      tap('Api')
      nameCustomer('Elena Paz')
      await register()
    }

    it('is emptied by it, so the order is in view', async () => {
      await find('elena')
      await registerElena()
      expect(field()).toHaveValue('')
      expect(cardNumbers()).toEqual(['#12', '#31', '#13'])
      expect(highlighted()).toEqual(['#31'])
    })

    it('stays when the order is refused', async () => {
      await find('elena')
      backend.unreachable('POST', '/api/orders')
      await registerElena()
      expect(field()).toHaveValue('elena')
    })
  })

  describe('and Ver pedido existente', () => {
    /** #8 for *Elena*, which finished 11 minutes ago. */
    const eight = () =>
      sampleOrder(8, { customerName: 'Elena', status: 'delivered', createdAt: minutesAgo(14), finishedAt: minutesAgo(11) })

    async function warnedOf(order: Order) {
      backend.refuse('POST', '/api/orders', 409, 'order_duplicate', { order, match: 'customer' })
      tap('Api')
      nameCustomer('Elena')
      await register()
      expect(inFront().getByRole('article')).toHaveTextContent(`#${order.number}`)
    }

    it('is emptied for an order that is in the queue', async () => {
      await find('rosa')
      await warnedOf(backend.orders.orders[1]!)
      click('Ver pedido existente')
      expect(field()).toHaveValue('')
      expect(highlighted()).toEqual(['#12'])
      expect(barLines()).toEqual(['1× Api'])
    })

    it('has the number of one that left it, highlighted once it is found', async () => {
      const order = eight()
      backend.orders = orderList([...backend.orders.orders, order])
      await announce('orders.changed')
      expect(cardNumbers()).toEqual(['#12', '#13'])
      await warnedOf(order)
      click('Ver pedido existente')
      expect(field()).toHaveValue('#8')
      expect(highlighted()).toEqual([])
      await pass(150)
      expect(cardNumbers()).toEqual(['#8'])
      expect(highlighted()).toEqual(['#8'])
      expect(barLines()).toEqual(['1× Api'])
      await pass(1400)
      expect(highlighted()).toEqual([])
    })

    it('highlights nothing when something else is typed before', async () => {
      const order = eight()
      backend.orders = orderList([...backend.orders.orders, order])
      await announce('orders.changed')
      await warnedOf(order)
      click('Ver pedido existente')
      await find('elena')
      expect(cardNumbers()).toContain('#8')
      expect(highlighted()).toEqual([])
    })
  })

  it('does not slide the cards as its results change, and still marks a new status', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const keyframes: Keyframe[] = []
    HTMLElement.prototype.animate = (frames) => {
      keyframes.push((frames as Keyframe[])[0]!)
      return {} as Animation
    }
    const tops = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return [...this.parentElement!.children].indexOf(this) * 100
    })
    try {
      // From here on the rows have a place.
      await announce('orders.changed')
      keyframes.length = 0
      await find('12')
      await find('1')
      await find('l')
      write('')
      expect(cardNumbers()).toEqual(['#12', '#13'])
      expect(keyframes).toEqual([])
      await find('rosa')
      fireEvent.click(inCard(57).getByRole('button', { name: /^Marcar entregado/ }))
      await settle()
      expect(keyframes.map((frame) => Object.keys(frame)[0])).toEqual(['boxShadow', 'transform'])
      expect(keyframes[1]!.transform).toBe('scale(0.6)')
    } finally {
      tops.mockRestore()
      Reflect.deleteProperty(HTMLElement.prototype, 'animate')
    }
  })
})
