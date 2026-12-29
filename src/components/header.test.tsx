import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { reservation } from '@/test/fakeReservations'
import { reduceMotion, renderApp, startApp } from '@/test/renderApp'

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
})

const header = () => within(screen.getByRole('banner'))
const buttons = () => header().getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)

describe('the header', () => {
  it('goes through its buttons with Tab in the order they are seen', async () => {
    backend.reservations.all = []
    await renderApp(backend)
    const user = userEvent.setup()
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    for (const name of ['Usar tema oscuro', 'Marcelo', 'Reservas', 'Administrar']) {
      await user.tab()
      expect(document.activeElement).toBe(header().getByRole('button', { name }))
    }
  })

  it('has its title between who is working and where to go', async () => {
    await renderApp(backend)
    const title = header().getByRole('heading', { name: 'Pedidos' })
    const isAfter = (name: string) =>
      Boolean(title.compareDocumentPosition(header().getByRole('button', { name })) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect([isAfter('Marcelo'), isAfter('Administrar')]).toEqual([false, true])
  })

  it('says how many reservations are still to come to a screen reader', async () => {
    backend.reservations.all = [reservation(1), reservation(2)]
    await renderApp(backend)
    expect(header().getByRole('button', { name: /^Reservas/ })).toHaveAccessibleName('Reservas: 2 por llegar hoy')
  })

  it('only has the theme during the setup', async () => {
    backend.access = { ...backend.access, hasManager: false, employees: [] }
    await startApp(backend)
    expect(buttons()).toEqual(['Usar tema oscuro'])
    expect(header().getByRole('heading', { name: 'Pedidos' })).toBeInTheDocument()
  })
})
