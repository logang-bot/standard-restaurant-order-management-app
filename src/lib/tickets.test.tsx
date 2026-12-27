import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionProvider } from '@/components/ConnectionProvider'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { createApi } from './api'
import { EventClient } from './events'
import { useTicket, useTicketDay } from './tickets'

const TICKET = '/api/orders/7/ticket'
const DAY = '/api/tickets'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(7)])
  backend.older = [sampleOrder(99, { businessDay: '2026-12-19', number: 1 })]
})
afterEach(() => vi.unstubAllGlobals())

const event = (type: string) => act(async () => FakeSocket.latest().receive({ seq: 1, type }))
const loads = (path: string) => backend.calls.filter((call) => call.path === path).length

function live<T>(hook: (day?: string) => T, day?: string) {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConnectionProvider api={api} client={client}>{children}</ConnectionProvider>
  )
  const { result, rerender } = renderHook(({ day }) => hook(day), { wrapper, initialProps: { day } })
  act(() => FakeSocket.latest().open())
  return { result, choose: (day?: string) => act(async () => rerender({ day })) }
}

/** Answers a path only when told to, in any order. */
function held(path: string) {
  const answers: ((body: unknown) => Promise<void>)[] = []
  backend.answer('GET', path, () => new Promise((resolve) => {
    answers.push((body) => act(async () => resolve(json(200, body))))
  }))
  return answers
}

describe('useTicket', () => {
  it.each(['orders.changed', 'access.changed', 'restaurant.changed', 'resync'])('loads it again on %s', async (type) => {
    const { result } = live(() => useTicket(7))
    await waitFor(() => expect(result.current.data?.columns).toBe(48))
    backend.ticketOptions = { header: '', footer: '', paperMm: 58 }
    await event(type)
    await waitFor(() => expect(result.current.data?.columns).toBe(32))
  })

  it('does not load it again on other events', async () => {
    live(() => useTicket(7))
    await waitFor(() => expect(loads(TICKET)).toBe(1))
    await event('menu.changed')
    await event('backups.status_changed')
    expect(loads(TICKET)).toBe(1)
  })

  it('drops an older answer that arrives late', async () => {
    const answers = held(TICKET)
    const { result } = live(() => useTicket(7))
    await event('orders.changed')
    await answers[1]!({ paperMm: 58, columns: 32, lines: [] })
    expect(result.current.data?.paperMm).toBe(58)
    await answers[0]!({ paperMm: 80, columns: 48, lines: [] })
    expect(result.current.data?.paperMm).toBe(58)
  })

  it('says that it failed only while there is nothing in view', async () => {
    backend.unreachable('GET', TICKET)
    const { result } = live(() => useTicket(7))
    await waitFor(() => expect(result.current.failed).toBe(true))
    backend.accept('GET', TICKET)
    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(result.current.data).toBeDefined())
    backend.unreachable('GET', TICKET)
    await event('orders.changed')
    expect(result.current.failed).toBe(false)
    expect(result.current.data).toBeDefined()
  })
})

describe('useTicketDay', () => {
  it('asks for a day only when one is chosen', async () => {
    const { result, choose } = live(useTicketDay)
    await waitFor(() => expect(result.current.data?.businessDay).toBe('2026-12-20'))
    await choose('2026-12-19')
    expect(result.current.data).toMatchObject({ businessDay: '2026-12-19', today: '2026-12-20' })
    expect(backend.calls.filter((call) => call.path === DAY).map((call) => call.text)).toEqual([undefined, '2026-12-19'])
  })

  it('keeps the day before until the next one arrives, and drops one that is not wanted any more', async () => {
    const answers = held(DAY)
    const { result, choose } = live(useTicketDay)
    const day = (businessDay: string) => ({ businessDay, today: '2026-12-20', orders: [], missing: [] })
    await answers[0]!(day('2026-12-20'))
    await choose('2026-12-19')
    expect(result.current.data?.businessDay).toBe('2026-12-20')
    await choose('2026-12-18')
    await answers[1]!(day('2026-12-19'))
    expect(result.current.data?.businessDay).toBe('2026-12-20')
    await answers[2]!(day('2026-12-18'))
    expect(result.current.data?.businessDay).toBe('2026-12-18')
  })

  it('says that another day failed, although one was in view', async () => {
    const { result, choose } = live(useTicketDay)
    await waitFor(() => expect(result.current.data).toBeDefined())
    backend.unreachable('GET', DAY)
    await choose('2026-12-19')
    expect(result.current.failed).toBe(true)
    await choose(undefined)
    expect(result.current.failed).toBe(false)
  })
})
