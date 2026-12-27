import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, MANAGER_PIN, employee, json, sampleAccess } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { useLiveAccess, type AccessData } from './access'
import { createApi } from './api'
import { EventClient } from './events'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.access = sampleAccess()
})
afterEach(() => vi.unstubAllGlobals())

const only = (name: string) => sampleAccess({ employees: [employee(1, name, { role: 'manager' })] })
const changed = (seq = 1) => act(() => FakeSocket.latest().receive({ seq, type: 'access.changed' }))

function live() {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  client.start()
  act(() => FakeSocket.latest().open())
  const hook = renderHook(({ reloadCount }) => useLiveAccess(api, client, reloadCount), {
    initialProps: { reloadCount: 0 },
  })
  const first = () => hook.result.current.data?.employees[0]?.name
  return { ...hook, api, first }
}

/** Answers `GET /api/access` only when told to, in any order. */
function heldLoads() {
  const answers: ((data: AccessData) => void)[] = []
  backend.answer(
    'GET',
    '/api/access',
    () => new Promise((resolve) => answers.push((data) => resolve(json(200, data)))),
  )
  return answers
}

describe('useLiveAccess', () => {
  it('reloads on access.changed and after a reconnect', async () => {
    const { first, rerender } = live()
    await waitFor(() => expect(first()).toBe('Ana'))
    backend.access = only('Rosa')
    changed()
    await waitFor(() => expect(first()).toBe('Rosa'))
    backend.access = only('Marta')
    rerender({ reloadCount: 1 })
    await waitFor(() => expect(first()).toBe('Marta'))
  })

  it('drops an older answer that arrives late', async () => {
    const answers = heldLoads()
    const { first } = live()
    changed()
    await act(async () => answers[1]!(only('Rosa')))
    await waitFor(() => expect(first()).toBe('Rosa'))
    await act(async () => answers[0]!(only('Marta')))
    expect(first()).toBe('Rosa')
  })

  it('reports a failed first load, and only that one', async () => {
    backend.unreachable('GET', '/api/access')
    const { result, first } = live()
    await waitFor(() => expect(result.current.failed).toBe(true))
    backend.answer('GET', '/api/access', () => json(200, backend.access))
    act(() => result.current.retry())
    await waitFor(() => expect(first()).toBe('Ana'))
    expect(result.current.failed).toBe(false)

    backend.unreachable('GET', '/api/access')
    changed()
    await act(async () => {})
    expect(result.current.failed).toBe(false)
    expect(first()).toBe('Ana')
  })

  it('locks Administrar when a request is refused for lack of access', async () => {
    const { result, api, first } = live()
    await waitFor(() => expect(first()).toBe('Ana'))
    backend.refuse('POST', '/api/menu/items', 403, 'manage_locked')
    // Closed, it stays closed.
    await act(() => api.send('POST', '/api/menu/items').catch(() => {}))
    expect(result.current.manage).toBe('closed')

    await act(async () => (await result.current.openManage(MANAGER_PIN))())
    expect(result.current.manage).toBe('open')
    await act(() => api.send('POST', '/api/menu/items').catch(() => {}))
    expect(result.current.manage).toBe('locked')
  })

  it('drops the current user when a request is refused because nobody is working', async () => {
    const { result, api, first } = live()
    await waitFor(() => expect(first()).toBe('Ana'))
    await act(async () => (await result.current.signIn(2))())
    await act(async () => (await result.current.openManage(MANAGER_PIN))())
    expect(result.current.user?.name).toBe('Ana')

    // Deactivated in another window that this one hasn't heard about.
    backend.access = only('Luis')
    backend.refuse('POST', '/api/orders', 403, 'session_required')
    await act(() => api.send('POST', '/api/orders').catch(() => {}))
    expect(result.current.user).toBeUndefined()
    // The list to choose from is the current one.
    expect(first()).toBe('Luis')
    expect(result.current.manage).toBe('open')
    await api.get('/api/menu')
    expect(backend.headers.at(-1)).not.toHaveProperty('X-Session')
  })

  it('sends the access of the current user and of Administrar', async () => {
    const { result, api, first } = live()
    await waitFor(() => expect(first()).toBe('Ana'))
    await act(async () => (await result.current.signIn(2))())
    await act(async () => (await result.current.openManage(MANAGER_PIN))())
    expect(result.current.user?.name).toBe('Ana')
    await api.get('/api/menu')
    expect(backend.headers.at(-1)).toMatchObject({ 'X-Session': 'session-1', 'X-Manage': 'manage-2' })
    act(() => result.current.closeManage())
    const last = backend.calls.length - 1
    expect(backend.calls[last]).toMatchObject({ method: 'DELETE', path: '/api/manage' })
    expect(backend.headers[last]).toHaveProperty('X-Manage', 'manage-2')
    await api.get('/api/menu')
    expect(backend.headers.at(-1)).not.toHaveProperty('X-Manage')
  })
})
