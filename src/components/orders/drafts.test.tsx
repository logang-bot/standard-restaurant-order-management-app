import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, PIN, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  announce, barForm, barLines, card, chooseUser, customer, inCard, nameCustomer, openCounter, register, tap,
} from '@/test/orderView'
import { button, click, front, openManage, press, reduceMotion } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
  // The rest stays real, so answers arrive.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pass = (minutes: number) => act(() => void vi.advanceTimersByTime(minutes * 60_000))
async function changeAccess(changes: Partial<typeof backend.access>) {
  backend.access = { ...backend.access, ...changes }
  await announce('access.changed')
}

/** *Api* for *Rosa* set aside, and #7 with one more dish in the bar. */
async function twoHalfMade() {
  backend.orders = orderList([sampleOrder(7, { customerName: 'Elena' })])
  await openCounter(backend)
  tap('Api')
  nameCustomer('Rosa')
  fireEvent.click(inCard(7).getByRole('button', { name: /^Editar/ }))
  tap('Api')
}
function bothAsTheyWere() {
  expect(barForm()).toHaveTextContent('Editando el pedido #7')
  expect(barForm()).toHaveTextContent('Hay otro pedido sin terminar: vuelve después de este')
  expect([barLines(), customer().value]).toEqual([['1× Silpancho', '1× Api'], 'Elena'])
  click('Descartar')
  expect([barLines(), customer().value]).toEqual([['1× Api'], 'Rosa'])
}

describe('a half-made order is kept', () => {
  it('while Administrar is open', async () => {
    await twoHalfMade()
    await openManage()
    expect(screen.queryByRole('form', { name: /^Editando/ })).not.toBeInTheDocument()
    click('Volver a pedidos')
    bothAsTheyWere()
  })

  it('when the app locks and someone else signs in, who then registers it', async () => {
    await twoHalfMade()
    await changeAccess({ requirePin: true, idleLockMinutes: 1 })
    pass(1)
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    await chooseUser(/^Luis/)
    // He has none yet, so he creates it.
    await press(PIN)
    await press(PIN)
    expect(button('Luis')).toBeInTheDocument()
    bothAsTheyWere()
    await register()
    expect(card(8)).toHaveTextContent('Rosa')
    expect(card(8)).toHaveTextContent('por Luis')
  })

  it('when the user changes', async () => {
    await twoHalfMade()
    click('Ana')
    await chooseUser(/^Luis/)
    bothAsTheyWere()
    await register()
    expect(card(8)).toHaveTextContent('por Luis')
  })

  it('while the screen is hidden, and the key that shows it does nothing else', async () => {
    await twoHalfMade()
    await changeAccess({ pinFree: true, hideAfterMinutes: 1 })
    pass(1)
    expect(screen.getByText('Pantalla oculta')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'x', code: 'KeyX' })
    expect(screen.queryByText('Pantalla oculta')).not.toBeInTheDocument()
    bothAsTheyWere()
  })
})
