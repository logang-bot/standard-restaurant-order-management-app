import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from './api'
import { EventClient } from './events'
import { useLiveMenu, type Menu } from './menu'
import { FakeBackend, json, sampleMenu } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const named = (name: string): Menu => {
  const menu = sampleMenu()
  menu.categories[0]!.name = name
  return menu
}
const loads = () => backend.calls.filter((call) => call.path === '/api/menu').length

function live() {
  const api = createApi('http://127.0.0.1:4000', 'secret')
  const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
  client.start()
  act(() => FakeSocket.latest().open())
  const hook = renderHook(({ reloadCount }) => useLiveMenu(api, client, reloadCount), {
    initialProps: { reloadCount: 0 },
  })
  const name = () => hook.result.current.menu?.categories[0]?.name
  return { ...hook, name }
}

/** Answers `GET /api/menu` only when told to, in any order. */
function heldLoads() {
  const answers: ((menu: Menu) => void)[] = []
  backend.answer(
    'GET',
    '/api/menu',
    () => new Promise((resolve) => answers.push((menu) => resolve(json(200, menu)))),
  )
  return answers
}

describe('useLiveMenu', () => {
  it.each(['menu.changed', 'business_day.changed'])('reloads on %s', async (type) => {
    const { name } = live()
    await waitFor(() => expect(name()).toBe('Platos'))
    backend.menu = named('Segundos')
    act(() => FakeSocket.latest().receive({ seq: 1, type }))
    await waitFor(() => expect(name()).toBe('Segundos'))
    expect(loads()).toBe(2)
  })

  it('ignores other events', async () => {
    const { name } = live()
    await waitFor(() => expect(name()).toBe('Platos'))
    act(() => FakeSocket.latest().receive({ seq: 1, type: 'backups.status_changed' }))
    expect(loads()).toBe(1)
  })

  it('reloads after a reconnect', async () => {
    const { name, rerender } = live()
    await waitFor(() => expect(name()).toBe('Platos'))
    backend.menu = named('Segundos')
    rerender({ reloadCount: 1 })
    await waitFor(() => expect(name()).toBe('Segundos'))
  })

  it('drops an older answer that arrives late', async () => {
    const answers = heldLoads()
    const { name } = live()
    act(() => FakeSocket.latest().receive({ seq: 1, type: 'menu.changed' }))
    await waitFor(() => expect(answers).toHaveLength(2))
    await act(async () => answers[1]!(named('Nuevo')))
    expect(name()).toBe('Nuevo')
    await act(async () => answers[0]!(named('Viejo')))
    expect(name()).toBe('Nuevo')
  })

  it('shows the menu a change returns, over a load sent before it', async () => {
    const answers = heldLoads()
    const { name, result } = live()
    await waitFor(() => expect(answers).toHaveLength(1))
    backend.acceptMenu('PATCH', '/api/menu/categories/1', 1, () => named('Segundos'))
    let id
    await act(async () => {
      id = await result.current.change('PATCH', '/api/menu/categories/1', { name: 'Segundos' })
    })
    expect(id).toBe(1)
    await act(async () => answers[0]!(named('Viejo')))
    expect(name()).toBe('Segundos')
  })

  it('reports a failed first load and can try again', async () => {
    backend.unreachable('GET', '/api/menu')
    const { name, result } = live()
    await waitFor(() => expect(result.current.failed).toBe(true))
    expect(name()).toBeUndefined()
    backend.answer('GET', '/api/menu', () => json(200, backend.menu))
    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(name()).toBe('Platos'))
  })

  it('keeps the menu when a later load fails', async () => {
    const { name, result } = live()
    await waitFor(() => expect(name()).toBe('Platos'))
    backend.unreachable('GET', '/api/menu')
    await act(async () => FakeSocket.latest().receive({ seq: 1, type: 'menu.changed' }))
    expect(result.current.failed).toBe(false)
    expect(name()).toBe('Platos')
  })
  it('reloads when asked to', async () => {
    const { name, result } = live()
    await waitFor(() => expect(name()).toBe('Platos'))
    backend.menu = named('Segundos')
    act(() => result.current.reload())
    await waitFor(() => expect(name()).toBe('Segundos'))
  })
})
