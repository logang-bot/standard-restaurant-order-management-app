import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { createApi } from './api'
import { EventClient } from './events'
import { useLiveOrders, type OrderList } from './orders'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(1)])
})
afterEach(() => vi.unstubAllGlobals())

const loads = () => backend.calls.filter((c) => c.method === 'GET' && c.path === '/api/orders').length
const receive = (type: string) => act(() => FakeSocket.latest().receive({ seq: 1, type }))

function live() {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  client.start()
  act(() => FakeSocket.latest().open())
  const hook = renderHook(({ reloadCount }) => useLiveOrders(api, client, reloadCount), {
    initialProps: { reloadCount: 0 },
  })
  const numbers = () => hook.result.current.list?.orders.map((order) => order.number)
  return { ...hook, numbers }
}

/** Answers `GET /api/orders` only when told to, in any order. */
function heldLoads() {
  const answers: ((list: OrderList) => void)[] = []
  backend.answer(
    'GET',
    '/api/orders',
    () => new Promise((resolve) => answers.push((list) => resolve(json(200, list)))),
  )
  return answers
}

describe('useLiveOrders', () => {
  it.each(['orders.changed', 'business_day.changed', 'access.changed'])('reloads on %s', async (type) => {
    const { numbers } = live()
    await waitFor(() => expect(numbers()).toEqual([1]))
    backend.orders = orderList([sampleOrder(2), sampleOrder(1)])
    receive(type)
    await waitFor(() => expect(numbers()).toEqual([2, 1]))
    expect(loads()).toBe(2)
  })

  it('ignores other events, and reloads after a reconnect and when asked to', async () => {
    const { numbers, result, rerender } = live()
    await waitFor(() => expect(numbers()).toEqual([1]))
    receive('menu.changed')
    expect(loads()).toBe(1)
    backend.orders = orderList([])
    rerender({ reloadCount: 1 })
    await waitFor(() => expect(numbers()).toEqual([]))
    backend.orders = orderList([sampleOrder(3)])
    act(() => result.current.reload())
    await waitFor(() => expect(numbers()).toEqual([3]))
  })

  it('drops an older answer that arrives late', async () => {
    const answers = heldLoads()
    const { numbers } = live()
    receive('orders.changed')
    await waitFor(() => expect(answers).toHaveLength(2))
    await act(async () => answers[1]!(orderList([sampleOrder(2)])))
    expect(numbers()).toEqual([2])
    await act(async () => answers[0]!(orderList([sampleOrder(1)])))
    expect(numbers()).toEqual([2])
  })

  it('keeps a failed first load apart from an empty day, and tries again', async () => {
    backend.unreachable('GET', '/api/orders')
    const { numbers, result } = live()
    await waitFor(() => expect(result.current.failed).toBe(true))
    expect(numbers()).toBeUndefined()
    backend.answer('GET', '/api/orders', () => json(200, orderList([])))
    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(numbers()).toEqual([]))
  })

  it('keeps the orders when a later load fails', async () => {
    const { numbers, result } = live()
    await waitFor(() => expect(numbers()).toEqual([1]))
    backend.unreachable('GET', '/api/orders')
    await act(async () => FakeSocket.latest().receive({ seq: 1, type: 'orders.changed' }))
    expect([numbers(), result.current.failed]).toEqual([[1], false])
  })
})

describe('the order that a request saves', () => {
  const save = async (hook: ReturnType<typeof live>, order = sampleOrder(2)) => {
    backend.answer('POST', '/api/orders', () => json(201, order))
    await act(async () => {
      expect(await hook.result.current.save('POST', '/api/orders', {})).toEqual(order)
    })
  }

  it('is shown at once, the newest first', async () => {
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([1]))
    await save(hook)
    expect(hook.numbers()).toEqual([2, 1])
  })

  it('takes the place of the one it changes', async () => {
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([1]))
    await save(hook)
    await save(hook, sampleOrder(1, { customerName: 'Otra', version: 2 }))
    expect(hook.numbers()).toEqual([2, 1])
    expect(hook.result.current.list?.orders[1]!.customerName).toBe('Otra')
  })

  it('is shown also when that of a later request for another one arrived first', async () => {
    backend.orders = orderList([sampleOrder(2), sampleOrder(1)])
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([2, 1]))
    let answer = () => {}
    backend.answer('PUT', '/api/orders/1', () => new Promise((resolve) => {
      answer = () => resolve(json(200, sampleOrder(1, { status: 'preparing' })))
    }))
    const first = hook.result.current.save('PUT', '/api/orders/1', {})
    await save(hook, sampleOrder(2, { status: 'ready' }))
    await act(async () => {
      answer()
      await first
    })
    expect(hook.result.current.list?.orders.map((order) => order.status)).toEqual(['ready', 'preparing'])
  })

  it('is not added to the list of today when it is of another day', async () => {
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([1]))
    await save(hook, sampleOrder(57, { businessDay: '2026-12-19', status: 'delivered' }))
    expect(hook.numbers()).toEqual([1])
  })

  it('takes its place when it is of the day before and still listed', async () => {
    backend.orders = orderList([sampleOrder(2), sampleOrder(1, { businessDay: '2026-12-19' })])
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([2, 1]))
    await save(hook, sampleOrder(1, { businessDay: '2026-12-19', status: 'preparing' }))
    expect(hook.result.current.list?.orders.map((order) => order.status)).toEqual(['new', 'preparing'])
  })

  it('is added when the new day started and the list is still of the one before', async () => {
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([1]))
    await save(hook, sampleOrder(2, { businessDay: '2026-12-21' }))
    expect(hook.numbers()).toEqual([2, 1])
  })

  it('stays when a load sent before it arrives late', async () => {
    const answers = heldLoads()
    const hook = live()
    await act(async () => answers[0]!(orderList([sampleOrder(1)])))
    receive('orders.changed')
    await save(hook)
    await act(async () => answers[1]!(orderList([sampleOrder(1)])))
    expect(hook.numbers()).toEqual([2, 1])
  })

  it('does not undo a newer change that arrived first', async () => {
    const hook = live()
    await waitFor(() => expect(hook.numbers()).toEqual([1]))
    let answer = () => {}
    backend.answer(
      'PUT',
      '/api/orders/1',
      () => new Promise((resolve) => (answer = () => resolve(json(200, sampleOrder(1, { version: 2 }))))),
    )
    const saved = hook.result.current.save('PUT', '/api/orders/1', {})
    backend.orders = orderList([sampleOrder(1, { version: 3 })])
    receive('orders.changed')
    await waitFor(() => expect(hook.result.current.list?.orders[0]!.version).toBe(3))
    await act(async () => {
      answer()
      await saved
    })
    expect(hook.result.current.list?.orders[0]!.version).toBe(3)
  })
})

describe('the settings of the orders', () => {
  it('are saved one at a time, and shown at once', async () => {
    const { result } = live()
    await waitFor(() => expect(result.current.list).toBeDefined())
    backend.unreachable('GET', '/api/orders')
    await act(() => result.current.saveSettings({ queueOrder: 'new_first' }))
    await act(() => result.current.saveSettings({ duplicateMinutes: 20 }))
    expect(backend.writes.map((call) => call.body)).toEqual([{ queueOrder: 'new_first' }, { duplicateMinutes: 20 }])
    expect(result.current.list).toMatchObject({ queueOrder: 'new_first', duplicateMinutes: 20 })
  })

  it('stay as they were when they can not be saved', async () => {
    const { result } = live()
    await waitFor(() => expect(result.current.list).toBeDefined())
    backend.unreachable('PUT', '/api/orders/settings')
    await act(async () => {
      await expect(result.current.saveSettings({ queueOrder: 'new_first' })).rejects.toThrow()
    })
    expect(result.current.list?.queueOrder).toBe('ready_first')
  })
})
