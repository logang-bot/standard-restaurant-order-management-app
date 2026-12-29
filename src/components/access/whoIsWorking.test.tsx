import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, chooseUser, openCounter, search } from '@/test/orderView'
import { front, reduceMotion } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(async () => {
  FakeSocket.reset()
  reduceMotion()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  backend = new FakeBackend()
  await openCounter(backend)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const background = () => document.querySelector('[data-entry]')
async function lock() {
  backend.access = { ...backend.access, requirePin: true, idleLockMinutes: 1 }
  await announce('access.changed')
  act(() => void vi.advanceTimersByTime(60_000))
  expect(front()).toHaveTextContent('¿Quién está atendiendo?')
}

describe('the background of ¿Quién está atendiendo?', () => {
  it('is only there while it is asked', async () => {
    expect(background()).toBeNull()
    await lock()
    expect(background()).toBeInTheDocument()
  })

  it('is below the header, which nothing covers', async () => {
    await lock()
    const header = document.querySelector('header')!
    expect(header).toHaveTextContent('Pedidos')
    expect(background()!.parentElement).toBe(header.nextElementSibling)
    expect(header).not.toContainElement(background() as HTMLElement)
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull()
  })

  it('leaves the order view as it was behind it, with its search', async () => {
    fireEvent.change(search(), { target: { value: 'sil' } })
    await lock()
    expect(search()).toHaveValue('sil')
    await chooseUser(/^Ana/)
    expect(screen.getByRole('heading', { name: /PIN/ })).toBeInTheDocument()
    expect(search()).toHaveValue('sil')
  })
})
