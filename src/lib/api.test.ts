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

  it('tells who listens that manager access is missing, and still fails', async () => {
    const fetchFn = vi.fn().mockImplementation(async () =>
      jsonResponse(403, { error: { code: 'manage_locked', message: 'x' } }),
    )
    const api = createApi('http://x', 't', fetchFn)
    const listener = vi.fn()
    const stop = api.onManageLocked(listener)
    await expect(api.send('POST', '/api/thing')).rejects.toMatchObject({ code: 'manage_locked' })
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    await expect(api.send('POST', '/api/thing')).rejects.toBeInstanceOf(ApiError)
    expect(listener).toHaveBeenCalledTimes(1)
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
