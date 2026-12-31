import { fireEvent, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import type { FakeBackend } from './fakeBackend'
import { goTo, openManage, renderApp, settle } from './renderApp'

/** Makes it Wednesday 30 December 2026 at one, and leaves the timers real. */
export const onSalesDay = () => vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 13) })

/** *Marcelo* in *Administrar → Ventas*. */
export async function openSales(backend: FakeBackend) {
  await renderApp(backend)
  await openManage()
  goTo('Ventas')
  await settle()
}

const hidden = true
/** The days in view, and whether it says that it loads. */
export const daysInView = () => screen.getByRole('heading', { name: 'Ventas', level: 2 }).nextElementSibling?.textContent ?? ''

/** What each figure says, or nothing when they aren't in the page. */
export const figures = () => {
  const summary = screen.queryByRole('region', { name: 'Resumen', hidden })
  return summary ? within(summary).getAllByRole('definition', { hidden }).map((figure) => figure.textContent!.replace(/\u00a0/g, ' ')) : []
}

export const period = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
export const chosenPeriod = () =>
  within(screen.getByRole('group', { name: 'Fechas' })).getByRole('radio', { checked: true }).closest('label')!.textContent
export async function choosePeriod(name: string) {
  fireEvent.click(period(name))
  await settle()
}

/** What was asked of the sales, in order. */
export const askedSales = (backend: FakeBackend) =>
  backend.calls.filter((call) => call.path === '/api/sales').map((call) => call.text)

/** Everything of *Ventas* in the page, also behind something. The other sections
 *  have the prices of the menu. */
export const salesSection = () =>
  screen.getByRole('heading', { name: 'Ventas', level: 2, hidden }).closest<HTMLElement>('.overflow-y-auto')!
/** Whether any amount is in it. */
export const hasAmounts = () => /Bs\u00a0/.test(salesSection().textContent!)
