import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { amount, noSales, sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { click, enterPin, goTo, nav, openManage, settle } from '@/test/renderApp'
import {
  askedSales, choosePeriod, chosenPeriod, daysInView, figures, hasAmounts, onSalesDay, openSales, period,
} from '@/test/salesScreen'

const TODAY = ['Bs 100,00', '3', 'Bs 33,33']
const MONTH = ['Bs 12.500,00', '1.210', 'Bs 10,33']
const EXPLAINED = /Suma los pedidos que no se anularon, también los que todavía no se entregaron\. La aplicación no registra pagos\./
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  onSalesDay()
  backend = new FakeBackend()
  backend.sales.of['period=this_month'] = sampleSales({ from: '2026-12-01', ...amount(1210, 1_250_000), averageCentavos: 1033 })
  backend.sales.of['from=2026-12-01&to=2026-12-30'] = backend.sales.of['period=this_month']
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Ventas', () => {
  it('is in the navigation, and opens on today', async () => {
    await openSales(backend)
    expect(within(nav()).getByRole('button', { name: 'Ventas' })).toHaveAttribute('aria-current', 'page')
    expect(chosenPeriod()).toBe('Hoy')
    expect(daysInView()).toBe('mié 30 dic')
    expect(figures()).toEqual(TODAY)
    expect(askedSales(backend)).toEqual(['period=today'])
  })

  it('says what the amounts are, next to the total', async () => {
    await openSales(backend)
    expect(within(screen.getByRole('region', { name: 'Resumen' })).getByText(EXPLAINED)).toBeInTheDocument()
  })

  it('shows another period, with its days', async () => {
    await openSales(backend)
    await choosePeriod('Este mes')
    expect(daysInView()).toBe('1 dic – 30 dic')
    expect(figures()).toEqual(MONTH)
  })

  it('keeps the period while switching sections, and asks for nothing', async () => {
    await openSales(backend)
    await choosePeriod('Este mes')
    goTo('Productos')
    goTo('Ventas')
    await settle()
    expect([chosenPeriod(), daysInView()]).toEqual(['Este mes', '1 dic – 30 dic'])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is on today again after Administrar was closed', async () => {
    await openSales(backend)
    await choosePeriod('Este mes')
    click('Volver a pedidos')
    await openManage()
    goTo('Ventas')
    await settle()
    expect([chosenPeriod(), figures()]).toEqual(['Hoy', TODAY])
  })
})

describe('nothing to show', () => {
  it('says that there are no orders today, and the periods stay', async () => {
    backend.sales.of['period=today'] = noSales()
    await openSales(backend)
    expect(screen.getByText('Todavía no hay pedidos hoy.')).toBeInTheDocument()
    expect([daysInView(), figures()]).toEqual(['mié 30 dic', []])
    await choosePeriod('Este mes')
    expect(figures()).toEqual(MONTH)
  })

  it('says it of other days too', async () => {
    backend.sales.of['period=last_month'] = noSales({ from: '2026-11-01', to: '2026-11-30' })
    await openSales(backend)
    await choosePeriod('Mes pasado')
    expect(screen.getByText('No hay pedidos en estas fechas.')).toBeInTheDocument()
  })

  it('has figures without an average when every order was cancelled', async () => {
    backend.sales.of['period=today'] = noSales({ cancelled: sampleSales().cancelled })
    await openSales(backend)
    expect(figures()).toEqual(['Bs 0,00', '0', '—'])
    expect(screen.queryByText('Todavía no hay pedidos hoy.')).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Anulados' })).getByText('El cliente se fue')).toBeInTheDocument()
  })

  it('says that it could not be loaded, without any amount, and tries again', async () => {
    backend.unreachable('GET', '/api/sales')
    await openSales(backend)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar las ventas de esas fechas.')
    expect([figures(), hasAmounts(), daysInView()]).toEqual([[], false, ''])
    backend.accept('GET', '/api/sales')
    click('Reintentar')
    await settle()
    expect(figures()).toEqual(TODAY)
  })

  it('does not leave the last figures under a period that failed', async () => {
    await openSales(backend)
    backend.unreachable('GET', '/api/sales')
    await choosePeriod('Mes pasado')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect([figures(), daysInView()]).toEqual([[], ''])
    expect(period('Mes pasado')).toBeChecked()
  })
})

describe('Ventas stays current', () => {
  it('when another window cancels an order', async () => {
    await openSales(backend)
    backend.sales.of['period=today'] = sampleSales({ ...amount(2, 5000), averageCentavos: 2500 })
    await announce('orders.changed')
    expect(figures()).toEqual(['Bs 50,00', '2', 'Bs 25,00'])
  })

  it('when another window renames a dish', async () => {
    await openSales(backend)
    const { dishes } = sampleSales()
    backend.sales.of['period=today'] = sampleSales({ dishes: dishes.map((dish) => ({ ...dish, name: `${dish.name} nuevo` })) })
    await announce('menu.changed')
    expect(within(screen.getByRole('table', { name: 'Más vendidos' })).getByText('Silpancho nuevo')).toBeInTheDocument()
  })

  it('when a new business day starts: a name goes on, and chosen dates stay', async () => {
    await openSales(backend)
    backend.sales.of['period=today'] = noSales({ today: '2026-12-31', from: '2026-12-31', to: '2026-12-31' })
    await announce('business_day.changed')
    expect([daysInView(), figures()]).toEqual(['jue 31 dic', []])

    await choosePeriod('Este mes')
    await choosePeriod('Otras fechas')
    await announce('business_day.changed')
    expect(daysInView()).toBe('1 dic – 30 dic')
    expect(askedSales(backend).slice(-2)).toEqual(['from=2026-12-01&to=2026-12-30', 'from=2026-12-01&to=2026-12-30'])
  })
})

describe('when Administrar locks', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(2026, 11, 30, 13) }))
  const lock = () => act(() => vi.advanceTimersByTime(5 * 60_000))

  it('no figure is in the page, and the period is still there after the PIN', async () => {
    await openSales(backend)
    await choosePeriod('Este mes')
    lock()
    await settle()
    expect(screen.getByRole('dialog')).toHaveTextContent('Administrar se bloqueó por falta de uso.')
    expect([figures(), hasAmounts()]).toEqual([[], false])

    backend.sales.of['period=this_month'] = sampleSales({ from: '2026-12-01', ...amount(1211, 1_255_000), averageCentavos: 1036 })
    await announce('orders.changed')
    expect(hasAmounts()).toBe(false)
    await enterPin()
    await settle()
    expect([chosenPeriod(), figures()]).toEqual(['Este mes', ['Bs 12.550,00', '1.211', 'Bs 10,36']])
  })
})
