import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import type { AccessData } from '@/lib/access'
import { FakeBackend, MANAGER_PIN, sampleAccess } from './fakeBackend'
import { amount, sampleSales } from './fakeSales'
import { FakeSocket } from './fakeSocket'
import { askManage, click, goTo, inFront, press, reduceMotion, settle, startApp } from './renderApp'

const hidden = true

/** The app in the PIN-free mode, for *Ana*, a receptionist, or whoever opens it. */
export class SalesWithoutPin {
  readonly backend = new FakeBackend()
  private seq = 0

  /** It is one o'clock on {@link SALES_TODAY}, and only answers arrive by themselves. */
  constructor() {
    FakeSocket.reset()
    reduceMotion()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date(2026, 11, 30, 13) })
    this.backend.access = sampleAccess({ pinFree: true, hideAfterMinutes: 60 })
    this.backend.sales.of['period=this_month'] = sampleSales({ from: '2026-12-01', ...amount(90, 900_000), averageCentavos: 10_000 })
  }

  /** What another window did. */
  async announce(event: string, changes: Partial<AccessData> = {}) {
    this.backend.access = { ...this.backend.access, ...changes }
    act(() => FakeSocket.latest().receive({ seq: ++this.seq, type: event }))
    await settle()
  }

  async open() {
    await startApp(this.backend)
    fireEvent.click(inFront().getByRole('button', { name: /^Ana/ }))
    await settle()
    await enterSales()
  }

  /** The method of the last call about the access of Administrar. */
  get lastManageCall() {
    return this.backend.calls.filter((call) => call.path === '/api/manage').at(-1)?.method
  }
}

export async function enterSales() {
  await askManage()
  goTo('Ventas')
  await settle()
}

export async function enterSalesPin(pin = MANAGER_PIN) {
  click('Ver ventas')
  await settle()
  await press(pin)
}

export const dialogs = () => screen.queryAllByRole('dialog', { hidden })
export const asksForPin = () => screen.queryByRole('button', { name: 'Ver ventas', hidden }) !== null
export const pass = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * 60_000))
