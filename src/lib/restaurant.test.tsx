import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConnectionProvider } from '@/components/ConnectionProvider'
import { FakeBackend, json } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { createApi } from './api'
import { EventClient } from './events'
import { useRestaurant, type Restaurant } from './restaurant'

const PATH = '/api/restaurant'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const named = (name: string): Restaurant => ({
  name, hasData: true, ticket: { header: '', footer: '', paperMm: 80 },
})
const event = (type: string) => act(async () => FakeSocket.latest().receive({ seq: 1, type }))

function live() {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ConnectionProvider api={api} client={client}>{children}</ConnectionProvider>
  )
  const { result } = renderHook(() => useRestaurant(), { wrapper })
  act(() => FakeSocket.latest().open())
  return { result, name: () => result.current.restaurant?.name }
}

/** Answers the loads only when told to, in any order. */
function heldLoads() {
  const answers: ((restaurant: Restaurant) => void)[] = []
  backend.answer(
    'GET', PATH,
    () => new Promise((resolve) => answers.push((next) => resolve(json(200, next)))),
  )
  return answers
}

describe('useRestaurant', () => {
  it('reloads on restaurant.changed and not on other events', async () => {
    const { name } = live()
    await waitFor(() => expect(name()).toBe('Pensión Doña Rosa'))
    backend.restaurant = named('Sabor')
    await event('menu.changed')
    expect(name()).toBe('Pensión Doña Rosa')
    await event('restaurant.changed')
    await waitFor(() => expect(name()).toBe('Sabor'))
  })

  it('reloads after a reconnect', async () => {
    const { name } = live()
    await waitFor(() => expect(name()).toBe('Pensión Doña Rosa'))
    backend.restaurant = named('Sabor')
    await event('resync')
    await waitFor(() => expect(name()).toBe('Sabor'))
  })

  it('drops an older answer that arrives late', async () => {
    const answers = heldLoads()
    const { name } = live()
    await event('restaurant.changed')
    await act(async () => answers[1]!(named('Nuevo')))
    await waitFor(() => expect(name()).toBe('Nuevo'))
    await act(async () => answers[0]!(named('Viejo')))
    expect(name()).toBe('Nuevo')
  })

  it('shows a saved name over a load sent before it', async () => {
    const answers = heldLoads()
    const { result, name } = live()
    await waitFor(() => expect(answers).toHaveLength(1))
    await act(() => result.current.saveName('Sabor'))
    expect(backend.writes).toEqual([{ method: 'PUT', path: PATH, body: { name: 'Sabor' } }])
    expect(name()).toBe('Sabor')
    await act(async () => answers[0]!(named('Viejo')))
    expect(name()).toBe('Sabor')
  })

  it('reports a failed first load, and only that one, and can try again', async () => {
    backend.unreachable('GET', PATH)
    const { result, name } = live()
    await waitFor(() => expect(result.current.failed).toBe(true))
    backend.answer('GET', PATH, () => json(200, backend.restaurant))
    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(name()).toBe('Pensión Doña Rosa'))

    backend.unreachable('GET', PATH)
    await event('restaurant.changed')
    expect(result.current.failed).toBe(false)
    expect(name()).toBe('Pensión Doña Rosa')
  })
})
