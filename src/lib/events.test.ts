import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeSocket } from '@/test/fakeSocket'
import { BACKOFF_MS, EventClient, MAX_BACKOFF_MS, backoffDelay } from './events'

function makeClient() {
  const client = new EventClient({
    url: 'ws://127.0.0.1:4000/api/events?token=t',
    createSocket: (url) => new FakeSocket(url),
    random: () => 0.5, // no jitter
  })
  const statuses: string[] = []
  const events: string[] = []
  let reloads = 0
  client.onStatus((s) => statuses.push(s))
  client.onEvent((e) => events.push(e.type))
  client.onReloadNeeded(() => {
    reloads += 1
  })
  return { client, statuses, events, reloads: () => reloads }
}

beforeEach(() => {
  FakeSocket.reset()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('backoffDelay', () => {
  it('grows and caps at 10 s', () => {
    const delays = Array.from({ length: 10 }, (_, i) => backoffDelay(i, () => 0.5))
    expect(delays).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000, 10_000, 10_000, 10_000])
  })

  it('never exceeds 10 s with maximum jitter', () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      expect(backoffDelay(attempt, () => 0.999)).toBeLessThanOrEqual(MAX_BACKOFF_MS)
      expect(backoffDelay(attempt, () => 0)).toBeGreaterThanOrEqual(0)
    }
  })

  it('applies up to ±20 % jitter', () => {
    expect(backoffDelay(0, () => 0)).toBe(400)
    expect(backoffDelay(0, () => 1)).toBe(600)
  })
})

describe('EventClient', () => {
  it('connects and reports open; delivers events', () => {
    const { client, statuses, events } = makeClient()
    client.start()
    expect(FakeSocket.latest().url).toContain('/api/events?token=t')
    FakeSocket.latest().open()
    FakeSocket.latest().receive({ seq: 0, type: 'hello' })
    FakeSocket.latest().receive({ seq: 1, type: 'order_created' })
    expect(statuses).toEqual(['open'])
    expect(events).toEqual(['hello', 'order_created'])
    expect(client.status).toBe('open')
  })

  it('reconnects after a drop and asks for a reload', () => {
    const { client, statuses, reloads } = makeClient()
    client.start()
    FakeSocket.latest().open()
    expect(reloads()).toBe(0) // first connection: nothing to reload

    FakeSocket.latest().drop()
    expect(statuses).toEqual(['open', 'closed'])
    expect(FakeSocket.instances).toHaveLength(1)

    vi.advanceTimersByTime(BACKOFF_MS[0])
    expect(FakeSocket.instances).toHaveLength(2)
    FakeSocket.latest().open()
    expect(statuses).toEqual(['open', 'closed', 'open'])
    expect(reloads()).toBe(1)
  })

  it('waits longer after each failed attempt, up to 10 s, and resets after success', () => {
    const { client } = makeClient()
    client.start()
    FakeSocket.latest().drop() // never opened

    const waits: number[] = []
    for (let i = 0; i < 8; i++) {
      const before = FakeSocket.instances.length
      let waited = 0
      while (FakeSocket.instances.length === before) {
        vi.advanceTimersByTime(100)
        waited += 100
      }
      waits.push(waited)
      FakeSocket.latest().drop()
    }
    expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000, 10_000])

    // A successful connection resets the backoff.
    vi.advanceTimersByTime(10_000)
    FakeSocket.latest().open()
    FakeSocket.latest().drop()
    const before = FakeSocket.instances.length
    vi.advanceTimersByTime(500)
    expect(FakeSocket.instances.length).toBe(before + 1)
  })

  it('asks for a reload on resync', () => {
    const { client, reloads, events } = makeClient()
    client.start()
    FakeSocket.latest().open()
    FakeSocket.latest().receive({ seq: 50, type: 'resync' })
    expect(reloads()).toBe(1)
    expect(events).toEqual(['resync'])
  })

  it('stops reconnecting when stopped', () => {
    const { client } = makeClient()
    client.start()
    FakeSocket.latest().open()
    client.stop()
    expect(FakeSocket.latest().closed).toBe(true)
    FakeSocket.latest().drop()
    vi.advanceTimersByTime(60_000)
    expect(FakeSocket.instances).toHaveLength(1)
  })

  it('ignores malformed messages', () => {
    const { client, events } = makeClient()
    client.start()
    FakeSocket.latest().open()
    FakeSocket.latest().onmessage?.(new MessageEvent('message', { data: 'not json' }))
    expect(events).toEqual([])
  })
})
