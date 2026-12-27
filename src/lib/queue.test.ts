import { describe, expect, it } from 'vitest'
import { orderList, sampleOrder } from '@/test/fakeBackend'
import type { Order, OrderList, OrderStatus } from './orders'
import { queueOf } from './queue'

const NOW = new Date('2026-12-20T16:00:00Z')
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000).toISOString()

const order = (n: number, status: OrderStatus, changes: Partial<Order> = {}) =>
  sampleOrder(n, { status, createdAt: minutesAgo(30), finishedAt: null, ...changes })
const finished = (n: number, minutes: number, changes: Partial<Order> = {}) =>
  order(n, 'delivered', { finishedAt: minutesAgo(minutes), ...changes })

/** The numbers in each part. The backend gives the newest first. */
function queue(orders: Order[], changes: Partial<OrderList> = {}) {
  const list = orderList([...orders].sort((a, b) => b.id - a.id), changes)
  const { active, finished, next, none } = queueOf(list, NOW)
  return { active: active.map((o) => o.number), finished: finished.map((o) => o.number), next: next?.number, none }
}

const FIVE = [
  order(3, 'ready'), order(4, 'preparing'), order(5, 'preparing'), order(6, 'new'), order(7, 'new'),
]

describe('the orders in progress', () => {
  it('are grouped with the ready ones first, the oldest first in each group', () => {
    expect(queue(FIVE).active).toEqual([3, 6, 7, 4, 5])
  })

  it('are grouped with the new ones first', () => {
    expect(queue(FIVE, { queueOrder: 'new_first' }).active).toEqual([6, 7, 4, 5, 3])
  })

  it('keep their order when the clock was set back between two of them', () => {
    expect(queue([order(1, 'new', { createdAt: minutesAgo(5) }), order(2, 'new', { createdAt: minutesAgo(60) })]).active)
      .toEqual([1, 2])
  })
})

describe('the next order', () => {
  it.each(['ready_first', 'new_first'] as const)('is the oldest new one with %s', (queueOrder) => {
    expect(queue(FIVE, { queueOrder }).next).toBe(6)
  })

  it('is the oldest in preparation when there is none new', () => {
    expect(queue(FIVE.slice(0, 3)).next).toBe(4)
  })

  it('is the oldest ready one when there is nothing else', () => {
    expect(queue([order(3, 'ready'), order(8, 'ready')]).next).toBe(3)
  })

  it('is none when nothing is in progress', () => {
    expect(queue([finished(1, 2)]).next).toBeUndefined()
    expect(queue([]).next).toBeUndefined()
  })
})

describe('the finished orders', () => {
  it('stay for 10 minutes, the last one finished first', () => {
    const cancelled = finished(3, 1, { status: 'cancelled', cancelReason: 'Pedido repetido' })
    const undone = finished(4, 5, { status: 'cancelled', undone: true })
    expect(queue([finished(1, 9), finished(2, 11), cancelled, undone])).toEqual({
      active: [], finished: [3, 4, 1], next: undefined, none: false,
    })
  })

  it('leave when the 10 minutes are over', () => {
    expect(queue([finished(1, 10)]).finished).toEqual([])
    expect(queue([finished(1, 9.99)]).finished).toEqual([1])
  })

  it('stay when they finished in the future, after the clock was set back', () => {
    expect(queue([finished(1, -45)]).finished).toEqual([1])
  })

  it('have the newest first when they finished together', () => {
    expect(queue([finished(1, 2), finished(2, 2)]).finished).toEqual([2, 1])
  })
})

describe('the orders of the day before', () => {
  const before = (n: number, minutes: number, changes: Partial<Order> = {}) =>
    order(n, 'new', { businessDay: '2026-12-19', createdAt: minutesAgo(minutes), ...changes })

  it('stay while they can be a duplicate, under the same rules', () => {
    const list = [before(56, 16), before(57, 14), before(58, 13, { status: 'delivered', finishedAt: minutesAgo(1) }), order(59, 'new')]
    expect(queue(list)).toEqual({ active: [57, 59], finished: [58], next: 57, none: false })
  })

  it('are not there with a shorter window', () => {
    expect(queue([before(57, 14)], { duplicateMinutes: 10 })).toMatchObject({ active: [], none: true })
  })
})

describe('a day', () => {
  it('without orders is not the same as one whose orders all finished', () => {
    expect(queue([]).none).toBe(true)
    expect(queue([finished(1, 60)])).toEqual({ active: [], finished: [], next: undefined, none: false })
  })
})
