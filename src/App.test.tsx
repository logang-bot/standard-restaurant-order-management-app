import { act, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backupStatus, json, orderList, sampleAccess, sampleMenu } from '@/test/fakeBackend'
import { FakeReservations, TODAY } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import App from './App'

const ready = { kind: 'ready', baseUrl: 'http://127.0.0.1:4000', token: 'secret' } as const
const createSocket = (url: string) => new FakeSocket(url)

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  FakeSocket.reset()
  fetchMock = vi.fn().mockImplementation(
    async (url: string) =>
      url.endsWith('/api/backups') ? json(200, backupStatus())
        : url.endsWith('/api/access') ? json(200, sampleAccess({ employees: [] }))
        : url.endsWith('/api/menu') ? json(200, sampleMenu())
        : url.endsWith('/api/orders') ? json(200, orderList([]))
        : url.endsWith('/api/reservations') ? json(200, new FakeReservations().day(TODAY))
        : json(200, { status: 'ok', appVersion: '0.1.0', schemaVersion: 1 }),
  )
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The connection state in the header. */
const connection = () => within(screen.getByRole('banner')).getByRole('status')

describe('App shell', () => {
  it('says nothing about the connection while starting and while it works', async () => {
    render(<App info={ready} createSocket={createSocket} />)
    expect(screen.getByRole('heading', { name: 'Pedidos' })).toBeInTheDocument()
    expect(connection()).toBeEmptyDOMElement()

    act(() => FakeSocket.latest().open())
    expect(connection()).toBeEmptyDOMElement()
  })

  it('says so when the first connection fails', () => {
    render(<App info={ready} createSocket={createSocket} />)
    act(() => FakeSocket.latest().drop())
    expect(connection()).toHaveTextContent('Sin conexión, reintentando…')
  })

  it('calls the health endpoint with the token and shows the version', async () => {
    render(<App info={ready} createSocket={createSocket} />)
    expect(await screen.findByText('v0.1.0')).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/api/health'))!
    expect(url).toBe('http://127.0.0.1:4000/api/health')
    expect(init.headers.Authorization).toBe('Bearer secret')
  })

  it('shows the lost connection and recovers without user action', async () => {
    vi.useFakeTimers()
    render(<App info={ready} createSocket={createSocket} />)
    act(() => FakeSocket.latest().open())
    expect(connection()).toBeEmptyDOMElement()
    const healthCallsBefore = fetchMock.mock.calls.length

    act(() => FakeSocket.latest().drop())
    expect(connection()).toHaveTextContent('Sin conexión, reintentando…')

    act(() => {
      vi.advanceTimersByTime(600)
    })
    act(() => FakeSocket.latest().open())
    expect(connection()).toBeEmptyDOMElement()

    // Data is reloaded after the reconnect.
    vi.useRealTimers()
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(healthCallsBefore))
  })

  it('shows the startup error screen instead of the shell', () => {
    render(<App info={{ kind: 'startupError', code: 'database_too_new' }} createSocket={createSocket} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo iniciar la aplicación')
    expect(screen.getByRole('alert')).toHaveTextContent('versión más nueva de la aplicación')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(FakeSocket.instances).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows a generic startup message for an unknown code', () => {
    render(<App info={{ kind: 'startupError', code: 'something_else' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Ocurrió un error inesperado al iniciar.')
  })
})
