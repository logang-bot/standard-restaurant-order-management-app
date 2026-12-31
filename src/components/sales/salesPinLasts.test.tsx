import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CancelledOrder } from '@/lib/cancelledOrders'
import { MANAGER_PIN, type FakeBackend } from '@/test/fakeBackend'
import { amount, sampleSales } from '@/test/fakeSales'
import { askManage, click, front, goTo, nav, press, settle, startApp } from '@/test/renderApp'
import { SalesWithoutPin, asksForPin, dialogs, enterSales, enterSalesPin, pass } from '@/test/salesPinFree'
import { choosePeriod, chosenPeriod, figures, hasAmounts } from '@/test/salesScreen'

const TODAY = ['Bs 100,00', '3', 'Bs 33,33']
const carlas = (id: number): CancelledOrder =>
  ({ id, businessDay: '2026-12-30', number: id, customerName: 'Carla', reason: 'x', cancelledBy: 'Ana' })
let app: SalesWithoutPin
let backend: FakeBackend

beforeEach(() => {
  app = new SalesWithoutPin()
  backend = app.backend
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('how long that PIN lasts', () => {
  const isOver = () => expect([asksForPin(), figures(), hasAmounts()]).toEqual([true, [], false])

  it('until someone goes to another section, and the period stays', async () => {
    await app.open()
    await enterSalesPin()
    await choosePeriod('Este mes')
    goTo('Productos')
    await settle()
    expect(app.lastManageCall).toBe('DELETE')
    expect(hasAmounts()).toBe(false)
    goTo('Ventas')
    await settle()
    isOver()
    await enterSalesPin()
    expect([chosenPeriod(), figures()[1]]).toEqual(['Este mes', '90'])
  })

  it('until Administrar is closed', async () => {
    await app.open()
    await enterSalesPin()
    click('Volver a pedidos')
    await settle()
    expect(app.lastManageCall).toBe('DELETE')
    await enterSales()
    isOver()
  })

  it('until 5 minutes pass without use, and Administrar stays open', async () => {
    await app.open()
    await enterSalesPin()
    pass(4)
    expect(figures()).toEqual(TODAY)
    fireEvent.pointerDown(document.body)
    pass(4)
    expect(figures()).toEqual(TODAY)
    pass(1)
    await settle()
    isOver()
    expect([dialogs().length, nav()]).toEqual([0, expect.anything()])
    expect(app.lastManageCall).toBe('DELETE')
  })

  it('also behind the hidden screen', async () => {
    backend.access.hideAfterMinutes = 1
    await app.open()
    await enterSalesPin()
    pass(2)
    expect(screen.getByText('Pantalla oculta')).toBeInTheDocument()
    pass(4)
    await settle()
    fireEvent.keyDown(document.body, { key: 'a', code: 'KeyA' })
    await settle()
    expect(screen.queryByText('Pantalla oculta')).not.toBeInTheDocument()
    isOver()
  })

  it('until the backend refuses it, as when its manager is deactivated', async () => {
    await app.open()
    await enterSalesPin()
    backend.refuse('GET', '/api/sales', 403, 'pin_required')
    await app.announce('orders.changed')
    isOver()
    backend.accept('GET', '/api/sales')
    await enterSalesPin()
    expect(figures()).toEqual(TODAY)
  })

  it('shows what was registered while it was locked', async () => {
    await app.open()
    await enterSalesPin()
    await choosePeriod('Este mes')
    pass(5)
    await settle()
    backend.sales.of['period=this_month'] = sampleSales({ from: '2026-12-01', ...amount(91, 905_000), averageCentavos: 9945 })
    await app.announce('orders.changed')
    isOver()
    await enterSalesPin()
    expect([chosenPeriod(), figures()[1]]).toEqual(['Este mes', '91'])
  })

  it('closes the list of cancelled orders with the figures', async () => {
    backend.sales.cancelled = [carlas(5)]
    await app.open()
    await enterSalesPin()
    click('Ver pedidos')
    await settle()
    expect(front()).toHaveTextContent('Carla')
    pass(5)
    await settle()
    expect([dialogs().length, document.body.textContent!.includes('Carla')]).toEqual([0, false])
    isOver()
  })

  it('locks when the next cancelled orders are refused', async () => {
    backend.sales.cancelled = Array.from({ length: 60 }, (_, i) => carlas(60 - i))
    await app.open()
    await enterSalesPin()
    click('Ver pedidos')
    await settle()
    backend.refuse('GET', '/api/sales/cancelled', 403, 'pin_required')
    click('Ver más')
    await settle()
    expect(dialogs()).toHaveLength(0)
    isOver()
  })
})

describe('when another window changes the mode', () => {
  async function openWithThePinOfAdministrar() {
    backend.access.pinFree = false
    await startApp(backend)
    await askManage()
    await press(MANAGER_PIN)
    goTo('Ventas')
    await settle()
  }

  it('locks the sales that were open with Administrar', async () => {
    await openWithThePinOfAdministrar()
    expect(figures()).toEqual(TODAY)
    await app.announce('access.changed', { pinFree: true })
    expect([asksForPin(), figures()]).toEqual([true, []])
  })

  it('locks them also when the backend says it first', async () => {
    await openWithThePinOfAdministrar()
    backend.access = { ...backend.access, pinFree: true }
    backend.sales.openedBy(undefined)
    await app.announce('orders.changed')
    await settle()
    expect([asksForPin(), figures()]).toEqual([true, []])
  })

  it('needs nothing more once the mode is off', async () => {
    await app.open()
    await app.announce('access.changed', { pinFree: false })
    expect([asksForPin(), figures()]).toEqual([false, TODAY])
  })
})
