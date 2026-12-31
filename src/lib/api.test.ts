import { describe, expect, it, vi } from 'vitest'
import { ApiError, createApi, errorMessage } from './api'

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('createApi', () => {
  it('sends the token and returns the JSON body on success', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, { status: 'ok' }))
    const api = createApi('http://127.0.0.1:4000', 'secret', fetchFn)

    await expect(api.get('/api/health')).resolves.toEqual({ status: 'ok' })
    const [url, init] = fetchFn.mock.calls[0]!
    expect(url).toBe('http://127.0.0.1:4000/api/health')
    expect(init.headers.Authorization).toBe('Bearer secret')
  })

  it('sends the current user and the manager access while there are any', async () => {
    const fetchFn = vi.fn().mockImplementation(async () => jsonResponse(200, {}))
    const api = createApi('http://x', 't', fetchFn)
    const headers = async () => {
      await api.get('/api/thing')
      return fetchFn.mock.lastCall![1].headers
    }
    api.setAccess('session', 'ana')
    api.setAccess('manage', 'marcelo')
    expect(await headers()).toMatchObject({ 'X-Session': 'ana', 'X-Manage': 'marcelo' })
    api.setAccess('manage', undefined)
    expect(await headers()).toEqual({ Authorization: 'Bearer t', 'X-Session': 'ana' })
  })

  it.each(['manage_locked', 'session_required'])(
    'tells who listens that a request was refused with %s, and still fails',
    async (code) => {
      const fetchFn = vi.fn().mockImplementation(async () =>
        jsonResponse(403, { error: { code, message: 'x' } }),
      )
      const api = createApi('http://x', 't', fetchFn)
      const listener = vi.fn()
      const stop = api.onAccessRefused(listener)
      await expect(api.send('POST', '/api/thing')).rejects.toMatchObject({ code })
      expect(listener.mock.calls).toEqual([[code]])
      stop()
      await expect(api.send('POST', '/api/thing')).rejects.toBeInstanceOf(ApiError)
      expect(listener).toHaveBeenCalledTimes(1)
    },
  )

  it.each([
    ['without a body', undefined, undefined, undefined],
    ['with one', { from: '2026-12-01' }, '{"from":"2026-12-01"}', 'application/json'],
  ])('downloads a file %s', async (_, body, sent, type) => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('PK', { headers: { 'Content-Type': 'application/zip' } }))
    const file = await createApi('http://x', 't', fetchFn).download('/api/file', body)
    expect([file.type, file.size]).toEqual(['application/zip', 2])
    const [url, { method, body: found, headers }] = fetchFn.mock.calls[0]!
    expect([url, method, found, headers['Content-Type']]).toEqual(['http://x/api/file', 'POST', sent, type])
  })

  it('says nothing about any other refusal', async () => {
    const fetchFn = vi.fn().mockImplementation(async () =>
      jsonResponse(403, { error: { code: 'pin_wrong', message: 'x' } }),
    )
    const api = createApi('http://x', 't', fetchFn)
    const listener = vi.fn()
    api.onAccessRefused(listener)
    await expect(api.send('POST', '/api/thing')).rejects.toBeInstanceOf(ApiError)
    expect(listener).not.toHaveBeenCalled()
  })

  it('says nothing about an access that was replaced while the request was on its way', async () => {
    let refuse = () => {}
    const fetchFn = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          refuse = () => resolve(jsonResponse(403, { error: { code: 'session_required', message: 'x' } }))
        }),
    )
    const api = createApi('http://x', 't', fetchFn)
    const listener = vi.fn()
    api.onAccessRefused(listener)
    api.setAccess('session', 'ana')
    const sent = api.send('POST', '/api/orders')
    api.setAccess('session', 'luis')
    refuse()
    await expect(sent).rejects.toMatchObject({ code: 'session_required' })
    expect(listener).not.toHaveBeenCalled()
  })

  it('gives the data an error carries, and none when it has none', async () => {
    const order = { id: 8 }
    const errors = [
      { code: 'order_duplicate', message: 'x', data: { order, match: 'items' } },
      { code: 'order_changed', message: 'x' },
    ]
    const fetchFn = vi.fn().mockImplementation(async () => jsonResponse(409, { error: errors.shift() }))
    const api = createApi('http://x', 't', fetchFn)
    const error = () => api.send('POST', '/api/orders').catch((e: unknown) => e as ApiError)
    expect(await error()).toMatchObject({ code: 'order_duplicate', data: { order, match: 'items' } })
    expect((await error()) as ApiError).toHaveProperty('data', undefined)
  })

  it('sends JSON bodies', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(200, {}))
    await createApi('http://x', 't', fetchFn).send('POST', '/api/thing', { a: 1 })
    const [, init] = fetchFn.mock.calls[0]!
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(init.body).toBe('{"a":1}')
  })

  it('turns a known error code into an ApiError with Spanish text', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse(404, { error: { code: 'not_found', message: 'no such endpoint' } }),
    )
    const error = await createApi('http://x', 't', fetchFn).get('/api/nope').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('not_found')
    expect((error as ApiError).status).toBe(404)
    expect(errorMessage((error as ApiError).code)).toBe('No se encontró lo solicitado.')
  })

  it('falls back to the generic text for an unknown code, never the backend message', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse(409, { error: { code: 'something_new', message: 'english detail' } }),
    )
    const error = (await createApi('http://x', 't', fetchFn).get('/x').catch((e: unknown) => e)) as ApiError
    expect(error.code).toBe('something_new')
    expect(errorMessage(error.code)).toBe('Ocurrió un error. Intente de nuevo.')
  })

  it('handles a non-JSON error body', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('oops', { status: 502 }))
    const error = (await createApi('http://x', 't', fetchFn).get('/x').catch((e: unknown) => e)) as ApiError
    expect(error.code).toBe('unknown')
    expect(errorMessage(error.code)).toBe('Ocurrió un error. Intente de nuevo.')
  })

  it('reports a network failure', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const error = (await createApi('http://x', 't', fetchFn).get('/x').catch((e: unknown) => e)) as ApiError
    expect(error.code).toBe('network')
    expect(errorMessage(error.code)).toBe('No hay conexión con el servidor interno.')
  })
})
