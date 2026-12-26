import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { createApi } from './api'
import { useLiveBackupStatus } from './backups'
import { EventClient } from './events'

const PATH = '/api/backups'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

describe('useLiveBackupStatus', () => {
  it('reports a failed first load, and only that one, and can try again', async () => {
    const api = createApi('http://127.0.0.1:4000', 'secret')
    const client = new EventClient({ url: 'ws://x', createSocket: (url) => new FakeSocket(url) })
    client.start()
    act(() => FakeSocket.latest().open())
    backend.unreachable('GET', PATH)
    const { result, rerender } = renderHook(
      ({ reloadCount }) => useLiveBackupStatus(api, client, reloadCount),
      { initialProps: { reloadCount: 0 } },
    )
    await waitFor(() => expect(result.current.failed).toBe(true))

    backend.answer('GET', PATH, () => json(200, backend.status))
    act(() => result.current.retry())
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(result.current.status).toBeDefined())

    backend.unreachable('GET', PATH)
    rerender({ reloadCount: 1 })
    await act(async () => {})
    expect(result.current.failed).toBe(false)
    expect(result.current.status).toBeDefined()
  })
})
