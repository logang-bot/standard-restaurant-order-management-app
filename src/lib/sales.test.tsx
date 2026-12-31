import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionProvider } from '@/components/ConnectionProvider'
import { FakeBackend, json } from '@/test/fakeBackend'
import { noSales, sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { createApi } from './api'
import { EventClient } from './events'
import { salesPath, useSales, type Choice } from './sales'

const RANGE = { from: '2026-12-01', to: '2026-12-10' }
let backend: FakeBackend
let seq: number

beforeEach(() => {
  FakeSocket.reset()
  seq = 0
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const asked = () => backend.calls.filter((call) => call.path === '/api/sales').map((call) => call.text)

async function reading(choice: Choice | undefined) {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConnectionProvider api={api} client={client}>{children}</ConnectionProvider>
  )
  const view = renderHook(({ choice }) => useSales(choice), { wrapper, initialProps: { choice } })
  act(() => FakeSocket.latest().open())
  await act(async () => {})
  return { ...view, choose: (choice: Choice | undefined) => act(async () => view.rerender({ choice })) }
}

/** Holds the answers of a period until they are let go, one by one. */
function held(query: string) {
  const waiting: ((response: Response) => void)[] = []
  backend.sales.answer = (asked) => (asked === query ? new Promise((resolve) => waiting.push(resolve)) : undefined)
  return (n: number, response: Response) => act(async () => waiting[n]!(response))
}

describe('the path of a period', () => {
  it.each([
    ['today', '/api/sales?period=today'],
    ['yesterday', '/api/sales?period=yesterday'],
    ['this_week', '/api/sales?period=this_week'],
    ['this_month', '/api/sales?period=this_month'],
    ['last_month', '/api/sales?period=last_month'],
    [RANGE, '/api/sales?from=2026-12-01&to=2026-12-10'],
  ] as const)('%j', (choice, path) => {
    expect(salesPath(choice)).toBe(path)
  })
})

describe('useSales', () => {
  it.each(['orders.changed', 'menu.changed', 'business_day.changed'])('loads the same period again on %s', async (type) => {
    await reading('this_month')
    act(() => FakeSocket.latest().receive({ seq: ++seq, type }))
    await waitFor(() => expect(asked()).toEqual(['period=this_month', 'period=this_month']))
  })

  it('does not on what changes no sale', async () => {
    await reading('today')
    act(() => FakeSocket.latest().receive({ seq: ++seq, type: 'reservations.changed' }))
    await act(async () => {})
    expect(asked()).toHaveLength(1)
  })

  it('loads again after a lost connection', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await reading('today')
    act(() => FakeSocket.latest().drop())
    await act(async () => vi.advanceTimersByTime(60_000))
    act(() => FakeSocket.latest().open())
    await act(async () => {})
    vi.useRealTimers()
    expect(asked().length).toBeGreaterThan(1)
  })

  it('keeps the last period until the next one arrives, and says that it waits', async () => {
    const { result, choose } = await reading('today')
    const letGo = held('period=last_month')
    await choose('last_month')
    expect(result.current).toMatchObject({ waiting: true, failed: false, data: { orders: 3 } })
    await letGo(0, json(200, sampleSales({ orders: 90 })))
    expect(result.current).toMatchObject({ waiting: false, data: { orders: 90 } })
  })

  it('drops an answer that is not wanted any more', async () => {
    const { result, choose } = await reading('today')
    const letGo = held('period=last_month')
    await choose('last_month')
    await choose(RANGE)
    await letGo(0, json(200, sampleSales({ orders: 90 })))
    expect(result.current.data?.orders).toBe(3)
  })

  it('has nothing without a period, and loads again with one', async () => {
    const { result, choose } = await reading('today')
    await choose(undefined)
    expect(result.current).toMatchObject({ data: undefined, waiting: false, failed: false })
    backend.sales.of['period=today'] = noSales()
    await choose('today')
    expect(result.current.data?.orders).toBe(0)
  })

  it('says why it was refused, also with figures in view', async () => {
    const { result } = await reading('today')
    expect(result.current.refusal).toBeUndefined()
    backend.refuse('GET', '/api/sales', 403, 'pin_required')
    act(() => FakeSocket.latest().receive({ seq: ++seq, type: 'orders.changed' }))
    await waitFor(() => expect(result.current.refusal).toBe('pin_required'))
    expect(result.current).toMatchObject({ failed: false, data: { orders: 3 } })
  })
})
