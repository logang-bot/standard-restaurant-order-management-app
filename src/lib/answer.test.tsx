import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionProvider } from '@/components/ConnectionProvider'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { useAnswer } from './answer'
import { createApi } from './api'
import { EventClient } from './events'
import type { OrderList } from './orders'

const PATH = '/api/orders'
const EVENTS = ['orders.changed']
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(7)])
})
afterEach(() => vi.unstubAllGlobals())

async function loaded() {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConnectionProvider api={api} client={client}>{children}</ConnectionProvider>
  )
  const { result, rerender } = renderHook(({ path }) => useAnswer<OrderList>(path, EVENTS), { wrapper, initialProps: { path: PATH } })
  act(() => FakeSocket.latest().open())
  await waitFor(() => expect(result.current.data?.orders).toHaveLength(1))
  return { result, go: (path: string) => act(async () => rerender({ path })) }
}

/** Holds the next answer until it is let go. */
function held() {
  let answer: (response: Response) => void
  backend.answer('GET', PATH, () => new Promise((resolve) => { answer = resolve }))
  return (response: Response) => act(async () => answer(response))
}

describe('reload', () => {
  it('waits until the new answer is shown', async () => {
    const { result } = await loaded()
    const letGo = held()
    const done = vi.fn()
    act(() => void result.current.reload().then(done))
    await act(async () => {})
    expect(done).not.toHaveBeenCalled()

    await letGo(json(200, orderList([sampleOrder(8), sampleOrder(7)])))
    expect(done).toHaveBeenCalledOnce()
    expect(result.current.data?.orders).toHaveLength(2)
  })

  it('also ends when it fails, and what there was stays', async () => {
    const { result } = await loaded()
    backend.unreachable('GET', PATH)
    await act(() => result.current.reload())
    expect(result.current.failed).toBe(false)
    expect(result.current.data?.orders).toHaveLength(1)
  })

  it('loads what is wanted now, also when it was asked for before', async () => {
    const { result, go } = await loaded()
    const { reload } = result.current
    await go('/api/menu')
    expect(result.current.shown).toBe('/api/menu')
    await act(() => reload())
    expect(result.current.shown).toBe('/api/menu')
  })
})
