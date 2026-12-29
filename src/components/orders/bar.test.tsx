import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/lib/orders'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, bar, barForm, barLines, card, cardNumbers, chooseUser, customer, dishes, doubleClick, highlighted,
  inCard, lineOf, nameCustomer, openCounter, openPill, register, said, saveButton, search, selectedPill, tap, tile,
  tiles,
} from '@/test/orderView'
import { button, click, front, inFront, press, reduceMotion, settle } from '@/test/renderApp'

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

const ORDERS = '/api/orders'
interface Sent {
  idempotencyKey: string
  confirmedDuplicateId?: number
  totalCentavos: number
}
/** What was sent to register orders. */
const sent = () =>
  backend.calls.filter((c) => c.method === 'POST' && c.path === ORDERS).map((c) => c.body as Sent)
const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
const service = (name: string) => bar().getByRole<HTMLInputElement>('radio', { name, hidden: true })
const later = () => act(() => new Promise((resolve) => setTimeout(resolve)))

/** An order in the bar: 1 *Silpancho* for *Carla*, not sent yet. */
async function readyForCarla() {
  await openCounter(backend)
  tap('Silpancho')
  nameCustomer('Carla')
}

describe('the order bar', () => {
  it('says how to begin with only a name', async () => {
    await openCounter(backend)
    nameCustomer('Carla')
    expect(barForm()).toHaveTextContent('Elija los productos para agregarlos al pedido')
    expect(saveButton()).toHaveTextContent('Registrar pedido')
    expect(saveButton()).toBeDisabled()
    expect(service('Para comer aquí')).toBeChecked()
  })

  it('shows every line, how many products there are, and the total', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Api', 'Silpancho')
    expect(barLines()).toEqual(['2× Silpancho', '1× Api'])
    expect(barForm()).toHaveTextContent('3 productos')
    expect(saveButton()).toHaveTextContent(/^Registrar · Bs\s76,50$/)
  })

  it('adds and removes one with the buttons of a line', async () => {
    await openCounter(backend)
    tap('Api')
    click('Agregar uno: Api')
    expect(barLines()).toEqual(['2× Api'])
    expect(barForm()).toHaveTextContent('2 productos')
    click('Quitar uno: Api')
    expect(barForm()).toHaveTextContent('1 producto')
    click('Quitar uno: Api')
    expect(barLines()).toEqual([])
    expect(saveButton()).toBeDisabled()
  })

  it('stops at 99 of a dish', async () => {
    await openCounter(backend)
    // Looked up once: finding a tile is slow.
    const api = tile('Api')
    for (let n = 0; n < 100; n++) fireEvent.click(api)
    expect(barLines()).toEqual(['99× Api'])
    expect(lineOf('Api').getByRole('button', { name: /^Agregar uno/ })).toBeDisabled()
  })

  it('stops at 50 dishes, and says why', async () => {
    await openCounter(backend)
    const many = Array.from({ length: 51 }, (_, n) => ({ ...backend.menu.items[0]!, id: 100 + n, name: `Plato ${n}` }))
    backend.menu = { ...backend.menu, items: many }
    await announce('menu.changed')
    const all = tiles()
    expect(all).toHaveLength(51)
    // In one go: showing the whole view again for each one takes seconds.
    act(() => all.slice(0, 50).forEach((dish) => dish.click()))
    expect(barLines()).toHaveLength(50)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(all[50]!)
    expect(barLines()).toHaveLength(50)
    expect(screen.getByRole('alert')).toHaveTextContent('Un pedido puede tener hasta 50 productos distintos.')
  })

  it('says how many lines are out of view', async () => {
    // jsdom has no layout: one line per 60px, and the list shows from the second.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const line = this.closest('form li')
      const index = line ? [...line.parentElement!.children].indexOf(line) : 1
      return new DOMRect(0, index * 60, 300, line ? 52 : 112)
    })
    await openCounter(backend)
    tap('Silpancho', 'Api')
    expect(barForm()).toHaveTextContent('2 productos · 1 más arriba')
    openPill('Sopas')
    tap('Chairo')
    openPill('Bebidas')
    tap(dishes().find((name) => name !== 'Api')!)
    expect(barForm()).toHaveTextContent('4 productos · 1 más arriba, 1 más abajo')
  })

  it('leaves it to each tile to say how to mark its dish sold out', async () => {
    await openCounter(backend)
    tap('Api')
    expect(tile('Silpancho')).toHaveAttribute('title', 'Clic derecho para marcarlo agotado')
    backend.changeItem(11, { soldOut: true })
    await announce('menu.changed')
    expect(tile('Silpancho')).toHaveAttribute('title', 'Clic derecho para volver a ofrecerlo')
  })

  it('sends Para llevar, and goes back to Para comer aquí', async () => {
    await readyForCarla()
    fireEvent.click(service('Para llevar'))
    await register()
    expect(sent()[0]).toMatchObject({ service: 'takeaway' })
    expect(card(1)).toHaveTextContent('Para llevar')
    expect(service('Para comer aquí')).toBeChecked()
  })
})

describe('the note of a line', () => {
  const note = () => inFront().getByLabelText<HTMLInputElement>(/^Nota para/)
  const openNote = (name = 'Agregar nota: Silpancho') => click(name)

  it('is written, shown under the dish, changed and removed', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Silpancho')
    openNote()
    fireEvent.change(note(), { target: { value: ' una sin cebolla ' } })
    click('Guardar')
    expect(barLines()).toEqual(['2× Silpancho'])
    expect(lineOf('Silpancho').getByText('una sin cebolla')).toBeInTheDocument()

    openNote('Editar nota: Silpancho')
    expect(note()).toHaveValue('una sin cebolla')
    fireEvent.change(note(), { target: { value: 'poco picante' } })
    fireEvent.keyDown(note(), { key: 'Enter' })
    expect(dialogs()).toHaveLength(0)
    expect(lineOf('Silpancho').getByText('poco picante')).toBeInTheDocument()

    openNote('Editar nota: Silpancho')
    click('Quitar nota')
    expect(lineOf('Silpancho').queryByText('poco picante')).not.toBeInTheDocument()
    expect(button('Agregar nota: Silpancho')).toBeInTheDocument()
  })

  it('is chosen from the suggestions, one or several', async () => {
    await openCounter(backend)
    tap('Silpancho')
    openNote()
    click('sin cebolla')
    click('poco picante')
    expect(note()).toHaveValue('sin cebolla, poco picante')
    expect(button('sin cebolla')).toHaveAttribute('aria-pressed', 'true')
    click('sin cebolla')
    expect(note()).toHaveValue('poco picante')
    click('Guardar')
    expect(lineOf('Silpancho').getByText('poco picante')).toBeInTheDocument()
  })

  it('has at most 80 characters', async () => {
    await openCounter(backend)
    tap('Silpancho')
    openNote()
    expect(note()).toHaveAttribute('maxlength', '80')
    fireEvent.change(note(), { target: { value: 'x'.repeat(75) } })
    click('sin cebolla')
    expect(note()).toHaveValue('x'.repeat(75))
  })

  it('stays as it was with Esc, and the focus goes back to its button', async () => {
    await openCounter(backend)
    tap('Silpancho')
    openNote()
    fireEvent.change(note(), { target: { value: 'sin hielo' } })
    await press('Escape')
    await later()
    expect(dialogs()).toHaveLength(0)
    expect(lineOf('Silpancho').queryByText('sin hielo')).not.toBeInTheDocument()
    expect(button('Agregar nota: Silpancho')).toHaveFocus()
    openNote()
    expect(note()).toHaveValue('')
  })
})

describe('a note that is still open', () => {
  const user = userEvent.setup()
  /** *Silpancho* for *Carla*, with a note that nobody saved. */
  async function noteOpen() {
    await readyForCarla()
    click('Agregar nota: Silpancho')
    click('sin cebolla')
    // The popover starts to listen for clicks outside a moment later.
    await later()
  }
  const hasNote = () => lineOf('Silpancho').queryByText('sin cebolla') !== null

  it('is sent with the order', async () => {
    await noteOpen()
    await user.click(saveButton())
    await settle()
    expect(sent()).toEqual([expect.objectContaining({ lines: [{ itemId: 11, quantity: 1, note: 'sin cebolla' }] })])
  })

  it('is kept by a tap on another dish, which is added', async () => {
    await noteOpen()
    await user.click(tile('Api'))
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
    expect(hasNote()).toBe(true)
    expect(dialogs()).toHaveLength(0)
  })

  it('comes back when emptying the bar is undone', async () => {
    await noteOpen()
    await user.click(button('Vaciar'))
    expect(barLines()).toEqual([])
    // Without a place: in jsdom every one is the same, and a second click there does nothing.
    click(/^Deshacer/)
    expect(hasNote()).toBe(true)
  })

  it('stays with its order when another one with that dish is edited', async () => {
    backend.orders = orderList([sampleOrder(7)])
    await noteOpen()
    await user.click(inCard(7).getByRole('button', { name: /^Editar/ }))
    expect(barForm()).toHaveTextContent('Editando el pedido #7')
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(hasNote()).toBe(false)
    await user.click(button('Descartar'))
    expect(hasNote()).toBe(true)
  })

  it('leaves the focus in the field that was clicked', async () => {
    await noteOpen()
    await user.click(customer())
    await later()
    await user.keyboard(' Paz')
    expect(customer()).toHaveValue('Carla Paz')
    expect(hasNote()).toBe(true)
  })
})

describe('registering', () => {
  it('saves the order, highlights it, says so, and empties the bar', async () => {
    backend.orders = orderList([sampleOrder(8, { customerName: 'José' })])
    await openCounter(backend)
    tap('Silpancho', 'Api')
    nameCustomer(' Fernando ')
    await register()
    expect(sent()).toEqual([
      {
        idempotencyKey: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
        customerName: 'Fernando',
        service: 'dine_in',
        lines: [{ itemId: 11, quantity: 1, note: '' }, { itemId: 31, quantity: 1, note: '' }],
        totalCentavos: 4150,
      },
    ])
    expect(cardNumbers()).toEqual(['#8', '#9'])
    expect(highlighted()).toEqual(['#9'])
    expect(said()).toEqual(['Pedido #9 de Fernando registrado'])
    expect([barLines(), customer().value]).toEqual([[], ''])
    expect(tile('Silpancho')).not.toHaveAccessibleName(/en el pedido/)
  })

  it('works with Enter in the name, and then typing searches', async () => {
    await openCounter(backend)
    tap('Silpancho')
    const user = userEvent.setup()
    await user.type(customer(), 'Carla{Enter}')
    await settle()
    expect(cardNumbers()).toEqual(['#1'])
    expect(customer()).not.toHaveFocus()
    await user.keyboard('sil')
    expect([search().value, customer().value]).toEqual(['sil', ''])
  })

  it('needs a name', async () => {
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('   ')
    await register()
    expect(sent()).toEqual([])
    expect(customer()).toHaveFocus()
    expect(customer()).toBeInvalid()
    expect(customer()).toHaveAttribute('placeholder', 'Falta el nombre')
    expect(customer()).toHaveAccessibleDescription('Falta el nombre')
    nameCustomer('C')
    expect(customer()).toBeValid()
    expect(customer()).toHaveAttribute('placeholder', 'Nombre del cliente')
  })

  it('does nothing with a name and no dishes', async () => {
    await openCounter(backend)
    nameCustomer('Carl')
    await userEvent.setup().type(customer(), 'a{Enter}')
    expect(sent()).toEqual([])
    expect(customer()).toHaveValue('Carla')
  })

  it('sends one request for a double click, and nothing changes meanwhile', async () => {
    await readyForCarla()
    let answer = () => {}
    backend.answer('POST', ORDERS, () => new Promise((resolve) => {
      answer = () => resolve(json(201, sampleOrder(1, { customerName: 'Carla' })))
    }))
    fireEvent.click(saveButton())
    fireEvent.click(saveButton())
    expect(sent()).toHaveLength(1)
    expect(barForm()).toHaveAttribute('inert')
    expect(saveButton()).toHaveAttribute('aria-busy', 'true')
    expect(saveButton()).toHaveTextContent('Registrando…')
    tap('Api')
    expect(barLines()).toEqual(['1× Silpancho'])
    answer()
    await settle()
    expect(barForm()).not.toHaveAttribute('inert')
    expect(barLines()).toEqual([])
  })
})

describe('what is done for the next customer while an order is being saved', () => {
  /** Sends the order of *Carla* with Enter, and returns its answer. */
  async function sending() {
    let answer = () => {}
    backend.answer('POST', ORDERS, () => new Promise((resolve) => {
      answer = () => resolve(json(201, sampleOrder(1, { customerName: 'Carla' })))
    }))
    const user = userEvent.setup()
    await user.type(customer(), 'Carla{Enter}')
    return { user, answer: async () => { answer(); await settle() } }
  }

  it('keeps the search', async () => {
    await openCounter(backend)
    tap('Api')
    const { user, answer } = await sending()
    await user.keyboard('s')
    await answer()
    await user.keyboard('il')
    expect(search()).toHaveValue('sil')
    expect(dishes()).toEqual(['Silpancho'])
  })

  it('does not add to an older search', async () => {
    await openCounter(backend)
    tap('Api')
    fireEvent.change(search(), { target: { value: 'api' } })
    const { user, answer } = await sending()
    await user.keyboard('sil')
    await answer()
    expect(search()).toHaveValue('sil')
  })

  it('keeps the category', async () => {
    await openCounter(backend)
    tap('Api')
    const { answer } = await sending()
    openPill('Bebidas')
    await answer()
    expect(selectedPill()).toBe('Bebidas')
  })
})

describe('a double click on the buttons of the bar', () => {
  const puts = () => backend.calls.filter((c) => c.method === 'PUT')
  const rosaIsLeft = () => {
    expect([barLines(), customer().value]).toEqual([['1× Api'], 'Rosa'])
    expect(sent()).toEqual([])
  }
  /** #7 is being edited, and *Api* for *Rosa* waits. */
  async function editWithRosaWaiting() {
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    tap('Api')
    nameCustomer('Rosa')
    fireEvent.click(inCard(7).getByRole('button', { name: /^Editar/ }))
  }

  it('does not register the order that was waiting', async () => {
    await editWithRosaWaiting()
    await doubleClick(saveButton(), saveButton)
    expect(puts()).toHaveLength(1)
    rosaIsLeft()
  })

  it('does not empty the one that was waiting for an edit', async () => {
    await editWithRosaWaiting()
    await doubleClick(button('Descartar'), () => button('Vaciar'))
    rosaIsLeft()
  })

  it('empties only one order', async () => {
    await openCounter(backend)
    tap('Silpancho')
    click('Vaciar')
    tap('Api')
    nameCustomer('Rosa')
    click(/^Deshacer/)
    expect(barLines()).toEqual(['1× Silpancho'])
    await doubleClick(button('Vaciar'), () => button('Vaciar'))
    rosaIsLeft()
  })

  it('does not send a refused order again before anyone reads why', async () => {
    await readyForCarla()
    backend.refuse('POST', ORDERS, 409, 'order_total_changed')
    await doubleClick(saveButton(), saveButton)
    expect(sent()).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent('Cambió un precio.')
  })
})

describe('an order that can not be saved', () => {
  const intact = () => expect([barLines(), customer().value]).toEqual([['1× Silpancho'], 'Carla'])
  const alert = () => screen.getByRole('alert')

  it('stays in the bar when the backend does not answer, and is safe to send again', async () => {
    await readyForCarla()
    backend.unreachable('POST', ORDERS)
    saveButton().focus()
    await register()
    expect(alert()).toHaveTextContent(
      'No se pudo registrar el pedido. No se perdió nada: pulse «Registrar» otra vez.',
    )
    intact()
    expect(saveButton()).toHaveFocus()
    backend.accept('POST', ORDERS)
    await register()
    const [first, second] = sent()
    expect(second!.idempotencyKey).toBe(first!.idempotencyKey)
    expect(cardNumbers()).toEqual(['#1'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The next order has another key.
    tap('Api')
    nameCustomer('Luz')
    await register()
    expect(sent()[2]!.idempotencyKey).not.toBe(first!.idempotencyKey)
  })

  it('can be sent again with Enter', async () => {
    await openCounter(backend)
    tap('Silpancho')
    backend.unreachable('POST', ORDERS)
    const user = userEvent.setup()
    await user.type(customer(), 'Carla{Enter}')
    await settle()
    expect(customer()).toHaveFocus()
    backend.accept('POST', ORDERS)
    await user.keyboard('{Enter}')
    await settle()
    expect(cardNumbers()).toEqual(['#1'])
  })

  it('shows the new price when it changed at the last moment', async () => {
    await readyForCarla()
    backend.refuse('POST', ORDERS, 409, 'order_total_changed')
    backend.changeItem(11, { priceCentavos: 4000 })
    await register()
    expect(alert()).toHaveTextContent('Cambió un precio. Revise el total e intente de nuevo.')
    intact()
    expect(saveButton()).toHaveTextContent('40,00')
    backend.accept('POST', ORDERS)
    await register()
    expect(sent().map((s) => s.totalCentavos)).toEqual([3500, 4000])
  })

  it('marks a dish that sold out at the last moment', async () => {
    await readyForCarla()
    backend.refuse('POST', ORDERS, 409, 'order_item_unavailable')
    backend.changeItem(11, { soldOut: true })
    await register()
    expect(alert()).toHaveTextContent('Un producto del pedido ya no está disponible.')
    intact()
    expect(lineOf('Silpancho').getByText('Agotado')).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it('becomes a change to the order when it had been saved', async () => {
    await readyForCarla()
    const saved = sampleOrder(12, { customerName: 'Carla' })
    backend.orders = orderList([saved])
    await announce('orders.changed')
    tap('Api')
    backend.refuse('POST', ORDERS, 409, 'order_key_used', { order: saved })
    await register()
    expect(alert()).toHaveTextContent('Este pedido ya estaba registrado como #12.')
    expect(barForm()).toHaveTextContent('Editando el pedido #12')
    expect(barLines()).toEqual(['1× Silpancho', '1× Api'])
    await register()
    expect(backend.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body])).toEqual([
      ['/api/orders/12', expect.objectContaining({ version: 1, totalCentavos: 4150, customerName: 'Carla' })],
    ])
    expect(inCard(12).getByText('Api')).toBeInTheDocument()
  })

  it('asks who is working when nobody is, and keeps the order for them', async () => {
    await readyForCarla()
    backend.access = {
      ...backend.access,
      employees: backend.access.employees.filter((e) => e.name !== 'Ana'),
    }
    backend.refuse('POST', ORDERS, 403, 'session_required')
    saveButton().focus()
    await register()
    expect(inFront().getByRole('heading')).toHaveTextContent('¿Quién está atendiendo?')
    expect(front()).toContainElement(document.activeElement as HTMLElement)
    backend.accept('POST', ORDERS)
    await chooseUser(/^Luis/)
    intact()
    await register()
    expect(card(1)).toHaveTextContent('por Luis')
  })

  it('says any other reason, with the bar as it was', async () => {
    await readyForCarla()
    backend.refuse('POST', ORDERS, 500, 'internal')
    await register()
    expect(alert()).toHaveTextContent('Ocurrió un error interno.')
    intact()
  })
})

describe('a dish in the bar that stops being available', () => {
  it.each([
    ['Agotado', { soldOut: true }, { soldOut: false }],
    ['Ya no está en el menú', { active: false }, { active: true }],
  ])('says %s and can not be registered until it is removed', async (text, change, back) => {
    await openCounter(backend)
    openPill('Sopas')
    tap('Chairo', 'Chairo')
    openPill('Bebidas')
    tap('Api')
    nameCustomer('Carla')
    backend.changeItem(21, change)
    await announce('menu.changed')
    expect(lineOf('Chairo').getByText(text)).toBeInTheDocument()
    expect(lineOf('Chairo').getByRole('button', { name: /^Agregar uno/ })).toBeDisabled()
    expect(saveButton()).toBeDisabled()
    fireEvent.submit(barForm())
    expect(sent()).toEqual([])

    backend.changeItem(21, back)
    await announce('menu.changed')
    expect(saveButton()).toBeEnabled()
    backend.changeItem(21, change)
    await announce('menu.changed')
    click('Quitar uno: Chairo')
    click('Quitar uno: Chairo')
    expect(barLines()).toEqual(['1× Api'])
    expect(saveButton()).toBeEnabled()
  })
})

describe('what keeps an order from being registered', () => {
  const status = () => bar().getByRole('status')

  it('is said by name, instead of how many products there are', async () => {
    await readyForCarla()
    tap('Api')
    expect(status()).toBeEmptyDOMElement()
    backend.changeItem(11, { soldOut: true })
    await announce('menu.changed')
    expect(status()).toHaveTextContent('Quite «Silpancho» para registrar')
    expect(barForm()).not.toHaveTextContent('2 productos')
    click('Quitar uno: Silpancho')
    expect(status()).toBeEmptyDOMElement()
    expect(barForm()).toHaveTextContent('1 producto')
  })

  it('is brought into view', async () => {
    await readyForCarla()
    tap('Api')
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    backend.changeItem(11, { soldOut: true })
    await announce('menu.changed')
    expect(scroll.mock.contexts).toHaveLength(1)
    expect(scroll.mock.contexts[0]).toBe(lineOf('Silpancho').getByText('Agotado').closest('li'))
  })
})

describe('an order that looks like another one', () => {
  const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString()
  const eight = () =>
    sampleOrder(8, { customerName: 'Carla', createdAt: minutesAgo(3), createdBy: { id: 1, name: 'Marcelo' } })

  async function warned(order: Order, match: 'items' | 'customer') {
    backend.orders = orderList([order])
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('carla')
    backend.refuse('POST', ORDERS, 409, 'order_duplicate', { order, match })
    saveButton().focus()
    await register()
  }

  it('shows the existing one, why, who registered it and when', async () => {
    await warned(eight(), 'customer')
    expect(inFront().getByRole('heading')).toHaveTextContent('¿Es un pedido repetido?')
    expect(front()).toHaveTextContent('Ya hay un pedido para «Carla» (#8). Lo registró Marcelo hace 3 min.')
    expect(inFront().getByRole('article')).toHaveTextContent('Silpancho')
    expect(inFront().getByRole('button', { name: 'Ver pedido existente' })).toHaveFocus()
  })

  it('says when the dishes are the same', async () => {
    await warned(eight(), 'items')
    expect(front()).toHaveTextContent(
      'El pedido #8 tiene exactamente los mismos productos. Lo registró Marcelo hace 3 min.',
    )
  })

  it('goes to the existing one, with the bar as it was', async () => {
    await warned(eight(), 'customer')
    click('Ver pedido existente')
    await later()
    expect(dialogs()).toHaveLength(0)
    expect(highlighted()).toEqual(['#8'])
    expect([barLines(), customer().value]).toEqual([['1× Silpancho'], 'carla'])
  })

  it('is registered anyway, unless there is another new one', async () => {
    await warned(eight(), 'customer')
    const nine = { ...eight(), id: 9, number: 9 }
    backend.refuse('POST', ORDERS, 409, 'order_duplicate', { order: nine, match: 'customer' })
    click('Registrar de todos modos')
    await settle()
    expect(front()).toHaveTextContent('(#9)')
    backend.accept('POST', ORDERS)
    click('Registrar de todos modos')
    await settle()
    expect(sent().map((s) => s.confirmedDuplicateId)).toEqual([undefined, 8, 9])
    expect(new Set(sent().map((s) => s.idempotencyKey)).size).toBe(1)
    expect(dialogs()).toHaveLength(0)
    expect(barLines()).toEqual([])
  })

  it('is not closed by a click outside, as the second one of a double click', async () => {
    await warned(eight(), 'customer')
    await later()
    const outside = document.querySelector('[data-slot="dialog-overlay"]')!
    fireEvent.pointerDown(outside)
    fireEvent.pointerUp(outside)
    fireEvent.click(outside, { detail: 1 })
    await later()
    expect(dialogs()).toHaveLength(1)
  })

  it('is left in the bar with Esc, and the focus goes back', async () => {
    await warned(eight(), 'customer')
    await press('Escape')
    await later()
    expect(dialogs()).toHaveLength(0)
    expect(sent()).toHaveLength(1)
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(saveButton()).toHaveFocus()
  })
})

describe('emptying the bar', () => {
  const clearButton = () => bar().queryByRole('button', { name: 'Vaciar' })

  it('is offered with dishes or a name, and not for an edit', async () => {
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    expect(clearButton()).not.toBeInTheDocument()
    nameCustomer('Carla')
    expect(clearButton()).toBeInTheDocument()
    nameCustomer('')
    expect(clearButton()).not.toBeInTheDocument()
    tap('Api')
    expect(clearButton()).toBeInTheDocument()
    fireEvent.click(inCard(7).getByRole('button', { name: /^Editar/ }))
    expect(clearButton()).not.toBeInTheDocument()
  })

  it('registers nothing, and can be undone', async () => {
    await openCounter(backend)
    tap('Silpancho', 'Api', 'Api')
    click('Agregar nota: Api')
    click('sin hielo')
    click('Guardar')
    nameCustomer('Rosa')
    fireEvent.click(service('Para llevar'))
    click('Vaciar')
    expect([barLines(), customer().value]).toEqual([[], ''])
    expect(service('Para comer aquí')).toBeChecked()
    expect(said()).toContain('Pedido vaciado')
    expect(sent()).toEqual([])

    click(/^Deshacer/)
    expect([barLines(), customer().value]).toEqual([['1× Silpancho', '2× Api'], 'Rosa'])
    expect(within(barForm()).getByText('sin hielo')).toBeInTheDocument()
    expect(service('Para llevar')).toBeChecked()
    expect(screen.queryByRole('button', { name: /^Deshacer/ })).not.toBeInTheDocument()
  })

  it('can be undone for 8 seconds', async () => {
    await openCounter(backend)
    tap('Api')
    vi.useFakeTimers()
    click('Vaciar')
    act(() => void vi.advanceTimersByTime(7999))
    expect(button(/^Deshacer/)).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(1))
    expect(screen.queryByRole('button', { name: /^Deshacer/ })).not.toBeInTheDocument()
  })

  it('keeps an order begun meanwhile when it is undone', async () => {
    await openCounter(backend)
    tap('Silpancho')
    click('Vaciar')
    tap('Api')
    click(/^Deshacer/)
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(barForm()).toHaveTextContent('Hay otro pedido sin terminar: vuelve después de este')
    // The order set aside takes its turn.
    click('Vaciar')
    expect(barLines()).toEqual(['1× Api'])
    expect(said()).toEqual(expect.arrayContaining(['Pedido vaciado', 'Vuelve el pedido que estaba sin terminar']))
  })
})
