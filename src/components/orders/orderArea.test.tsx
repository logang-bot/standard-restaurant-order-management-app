import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, orderList, sampleOrder } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, bar, barForm, barLines, chooseUser, customer, inCard, isBarInView, nameCustomer, openCounter, openPill,
  register, saveButton, search, tap, tile, tiles, today,
} from '@/test/orderView'
import { button, click, front, openManage, reduceMotion, settle } from '@/test/renderApp'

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

const service = (name: string) => bar().getByRole<HTMLInputElement>('radio', { name, hidden: true })
const edit = (number: number) => fireEvent.click(inCard(number).getByRole('button', { name: /^Editar/ }))
/** Searches for something that is no dish, and uses it as a name. */
function nameFromSearch(name: string) {
  fireEvent.change(search(), { target: { value: name } })
  click(/como nombre del cliente$/)
}

describe('the order bar appears with the order', () => {
  it('is not there when the app opens', async () => {
    await openCounter(backend)
    expect(isBarInView()).toBe(false)
    expect(tiles().length).toBeGreaterThan(0)
    expect(today().getByRole('heading', { name: 'Pedidos de hoy' })).toBeInTheDocument()
  })

  it('appears with the first dish', async () => {
    await openCounter(backend)
    tap('Silpancho')
    expect(isBarInView()).toBe(true)
    expect(barLines()).toEqual(['1× Silpancho'])
  })

  it('appears with a name from a search, with the focus on it', async () => {
    await openCounter(backend)
    nameFromSearch('Fernando')
    expect(isBarInView()).toBe(true)
    expect(customer()).toHaveValue('Fernando')
    expect(customer()).toHaveFocus()
  })

  it('appears with an order started from a reservation', async () => {
    backend.reservations.all = [reservation(1, { customerName: 'Carla', status: 'arrived' })]
    await openCounter(backend)
    click(/^Reservas/)
    await settle()
    click('Empezar pedido: reserva de Carla')
    await settle()
    expect(isBarInView()).toBe(true)
    expect([customer().value, barLines()]).toEqual(['Carla', []])
  })

  it('goes away once the order is registered, and comes back when that is undone', async () => {
    await openCounter(backend)
    tap('Silpancho')
    nameCustomer('Fernando')
    await register()
    expect(isBarInView()).toBe(false)
    click('Deshacer pedido')
    await settle()
    expect(isBarInView()).toBe(true)
    expect([customer().value, barLines()]).toEqual(['Fernando', ['1× Silpancho']])
  })

  it('stays with the order that was set aside', async () => {
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    tap('Api')
    nameCustomer('Rosa')
    edit(7)
    expect(isBarInView()).toBe(true)
    await register()
    expect(isBarInView()).toBe(true)
    expect(customer()).toHaveValue('Rosa')
  })

  it('is there while an order is edited, also without anything set aside', async () => {
    backend.orders = orderList([sampleOrder(7)])
    await openCounter(backend)
    edit(7)
    expect(isBarInView()).toBe(true)
    click('Descartar')
    expect(isBarInView()).toBe(false)
  })

  it('comes back with the order after a lock', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    await openCounter(backend)
    tap('Api')
    backend.access = { ...backend.access, requirePin: true, idleLockMinutes: 1 }
    await announce('access.changed')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    expect(barLines()).toEqual(['1× Api'])
    expect(isBarInView()).toBe(true)
  })

  it('comes back from Administrar with the order', async () => {
    await openCounter(backend)
    tap('Api')
    await openManage()
    click('Volver a pedidos')
    expect(isBarInView()).toBe(true)
    await chooseUserAgainIfAsked()
  })
})

async function chooseUserAgainIfAsked() {
  if (screen.queryByRole('heading', { name: /atendiendo/ })) await chooseUser(/^Ana/)
}

describe('the order bar goes away with the last of the order', () => {
  it('and the next order is a new one, for here', async () => {
    await openCounter(backend)
    tap('Api')
    fireEvent.click(service('Para llevar'))
    click('Quitar uno: Api')
    expect(isBarInView()).toBe(false)
    tap('Silpancho')
    expect(isBarInView()).toBe(true)
    expect(barLines()).toEqual(['1× Silpancho'])
    expect(service('Para comer aquí')).toBeChecked()
  })

  it('but not while the name is being corrected', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    const user = userEvent.setup()
    await user.keyboard('{Backspace>5/}')
    expect(customer()).toHaveValue('')
    expect(isBarInView()).toBe(true)
    await user.keyboard('Karla')
    expect(customer()).toHaveValue('Karla')
    expect(customer()).toHaveFocus()
  })

  it('and once the focus leaves the name that was deleted', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    const user = userEvent.setup()
    await user.keyboard('{Backspace>5/}')
    act(() => search().focus())
    expect(isBarInView()).toBe(false)
  })

  it('without keeping spaces as a name', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    nameCustomer('   ')
    act(() => search().focus())
    tap('Api')
    expect(customer()).toHaveValue('')
  })

  it('but not when another window takes the focus', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    nameCustomer('')
    // The field is still the active element, as when someone changes to another window.
    fireEvent.blur(customer())
    expect(isBarInView()).toBe(true)
  })

  it('and Deshacer brings back one that only had a name', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    act(() => customer().blur())
    click('Vaciar')
    expect(isBarInView()).toBe(false)
    click(/^Deshacer/)
    expect(isBarInView()).toBe(true)
    expect(customer()).toHaveValue('Carla')
  })
})

describe('the order bar without all it needs', () => {
  it('says how to begin with a name and no dishes, and can not register', async () => {
    await openCounter(backend)
    nameFromSearch('Carla')
    expect(barForm()).toHaveTextContent('Elija los productos para agregarlos al pedido')
    expect(saveButton()).toBeDisabled()
  })

  it('marks the name as missing and gives it the focus', async () => {
    await openCounter(backend)
    tap('Api')
    await register()
    expect(isBarInView()).toBe(true)
    expect(customer()).toBeInvalid()
    expect(customer()).toHaveFocus()
  })
})

describe('Tab without an order', () => {
  it('goes from the dishes to Pedidos de hoy', async () => {
    await openCounter(backend)
    openPill('Sopas')
    const user = userEvent.setup()
    act(() => tiles().at(-1)!.focus())
    await user.tab()
    expect(today().getByRole('textbox')).toHaveFocus()
  })

  it('goes through the order when there is one', async () => {
    await openCounter(backend)
    tap('Api')
    const user = userEvent.setup()
    act(() => tile('Api').focus())
    await user.tab()
    expect(customer()).toHaveFocus()
    expect(button('Vaciar')).toBeInTheDocument()
  })
})
