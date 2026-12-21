import { describe, expect, it } from 'vitest'
import { eventsUrl, readBackendInfo } from './backend'

describe('readBackendInfo', () => {
  it('uses the values injected by the desktop app', () => {
    expect(readBackendInfo({ baseUrl: 'http://127.0.0.1:4000', token: 't' }, {})).toEqual({
      kind: 'ready',
      baseUrl: 'http://127.0.0.1:4000',
      token: 't',
    })
  })

  it('reports an injected startup error', () => {
    expect(readBackendInfo({ startupError: 'database_too_new' }, {})).toEqual({
      kind: 'startupError',
      code: 'database_too_new',
    })
  })

  it('falls back to Vite env values for browser development', () => {
    expect(
      readBackendInfo(undefined, { VITE_BACKEND_URL: 'http://127.0.0.1:4123', VITE_BACKEND_TOKEN: 'dev' }),
    ).toEqual({ kind: 'ready', baseUrl: 'http://127.0.0.1:4123', token: 'dev' })
  })

  it('reports server_failed when nothing tells it where the backend is', () => {
    expect(readBackendInfo(undefined, {})).toEqual({ kind: 'startupError', code: 'server_failed' })
  })
})

describe('eventsUrl', () => {
  it('switches to ws and puts the token in the query', () => {
    expect(eventsUrl('http://127.0.0.1:4000', 'a-b_c')).toBe('ws://127.0.0.1:4000/api/events?token=a-b_c')
  })
})
