import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SLOW_MS } from '@/lib/slow'
import { FakeBackend, json } from '@/test/fakeBackend'
import { sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { choosePeriod, chosenPeriod, daysInView, figures, onSalesDay, openSales } from '@/test/salesScreen'

const NOVEMBER = sampleSales({ from: '2026-11-01', to: '2026-11-30', orders: 90 })
let backend: FakeBackend
let letGo: () => Promise<void>

/** Holds the answers of a period from now on. */
function hold(query: string) {
  backend.sales.answer = (asked) =>
    asked === query ? new Promise((resolve) => { letGo = () => act(async () => resolve(json(200, NOVEMBER))) }) : undefined
}
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
const isFaded = () => screen.getByRole('region', { name: 'Resumen' }).parentElement!.className.includes('opacity-50')

beforeEach(() => {
  FakeSocket.reset()
  onSalesDay()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('another period', () => {
  it('leaves the days and the figures of before until it arrives', async () => {
    await openSales(backend)
    hold('period=last_month')
    await choosePeriod('Mes pasado')
    expect([chosenPeriod(), daysInView(), figures()[1]]).toEqual(['Mes pasado', 'mié 30 dic', '3'])
    await letGo()
    expect([daysInView(), figures()[1]]).toEqual(['1 nov – 30 nov', '90'])
  })

  it('says that it loads once it takes long, and fades what is still there', async () => {
    await openSales(backend)
    hold('period=last_month')
    await choosePeriod('Mes pasado')
    expect([daysInView(), isFaded()]).toEqual(['mié 30 dic', false])
    await wait(SLOW_MS + 50)
    expect([daysInView(), isFaded(), figures()[1]]).toEqual(['mié 30 dicCargando…', true, '3'])
    await letGo()
    expect([daysInView(), isFaded(), figures()[1]]).toEqual(['1 nov – 30 nov', false, '90'])
  })

  it('says nothing when it is quick', async () => {
    await openSales(backend)
    backend.sales.of['period=last_month'] = NOVEMBER
    await choosePeriod('Mes pasado')
    expect(daysInView()).toBe('1 nov – 30 nov')
    await wait(SLOW_MS + 50)
    expect([daysInView(), isFaded()]).toEqual(['1 nov – 30 nov', false])
  })
})

it('says that the first ones load, if they take long', async () => {
  hold('period=today')
  await openSales(backend)
  expect(daysInView()).toBe('')
  await wait(SLOW_MS + 50)
  expect(daysInView()).toBe('Cargando…')
  await letGo()
  expect(figures()[1]).toBe('90')
})

it('says nothing when an order loads the same period again', async () => {
  await openSales(backend)
  hold('period=today')
  await announce('orders.changed')
  await wait(SLOW_MS + 50)
  expect([daysInView(), isFaded()]).toEqual(['mié 30 dic', false])
})
