import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { button, click, settle } from '@/test/renderApp'
import { customers, heading, openReservations, rowOf, summary, TOMORROW } from '@/test/reservationsView'

const SEARCH = '/api/reservations/search'
let backend: FakeBackend
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), shouldAdvanceTime: true })
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const field = () => screen.getByRole('textbox', { name: 'Buscar por nombre o teléfono' })
const type = (text: string) => fireEvent.change(field(), { target: { value: text } })
async function searchFor(text: string) {
  type(text)
  await act(() => vi.advanceTimersByTimeAsync(200))
}
const searched = () => backend.calls.filter(({ path }) => path === SEARCH).map(({ text }) => text)

/** *Carla* today and next year, and *Rosa* tomorrow. */
const open = () =>
  openReservations(
    backend,
    reservation(1),
    reservation(2, { businessDay: TOMORROW, customerName: 'Rosa', phone: '2 241 5566' }),
    reservation(3, { businessDay: '2027-01-09', startsAt: '2027-01-09T13:00', shift: 'lunch' }),
  )

describe('searching', () => {
  it('asks once after several characters', async () => {
    await open()
    type('c')
    type('ca')
    await searchFor('car')
    expect(searched()).toEqual(['car'])
    expect([heading().textContent, summary()]).toEqual(['Resultados', '2 reservas'])
  })

  it('says the day and the shift of each one', async () => {
    await open()
    await searchFor('carla')
    expect(rowOf(1)).toHaveTextContent(/^lun 21 dic20:00 · Cena/)
    expect(rowOf(3)).toHaveTextContent(/^sáb 9 ene 202713:00 · Almuerzo/)
  })

  it('says the date of the calendar after midnight, and which night it is', async () => {
    await openReservations(backend, reservation(1, { startsAt: '2026-12-22T00:30' }))
    await searchFor('carla')
    expect(rowOf(1)).toHaveTextContent(/^mar 22 dic00:30 · Cenanoche del lun 21 dic/)
  })

  it('drops an answer that is late', async () => {
    await open()
    const answers: Record<string, (response: Response) => void> = {}
    backend.answer('GET', SEARCH, (_body, _headers, text) => new Promise((resolve) => { answers[text] = resolve }))
    await searchFor('car')
    await searchFor('rosa')
    await act(async () => answers.rosa!(json(200, backend.reservations.search('rosa'))))
    await act(async () => answers.car!(json(200, backend.reservations.search('car'))))
    expect(customers()).toEqual(['Rosa'])
  })

  it('has the same actions as the day', async () => {
    await open()
    await searchFor('carla')
    click('Llegó: reserva de Carla')
    await settle()
    expect(rowOf(1).querySelector('[data-badge]')).toHaveTextContent('Llegó')
  })

  it('follows a change in another window', async () => {
    await open()
    await searchFor('rosa')
    backend.reservations.move(2, 'cancelled')
    await announce('reservations.changed')
    expect(rowOf(2)).toHaveTextContent('Cancelada')
  })

  it('says when nobody matches', async () => {
    await open()
    await searchFor('zoila')
    expect(screen.getByText('Ninguna reserva coincide con «zoila».')).toBeInTheDocument()
  })

  it('says when there are more', async () => {
    await open()
    backend.answer('GET', SEARCH, () => json(200, { reservations: backend.reservations.all, more: true }))
    await searchFor('a')
    expect(screen.getByText('Hay más reservas. Escriba algo más para encontrarlas.')).toBeInTheDocument()
  })

  it('offers to try again when it fails', async () => {
    await open()
    backend.unreachable('GET', SEARCH)
    await searchFor('carla')
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo buscar.')
    backend.accept('GET', SEARCH)
    click('Reintentar')
    await waitFor(() => expect(customers()).toEqual(['Carla', 'Carla']))
  })
})

describe('leaving a search', () => {
  it.each([
    ['Esc', () => fireEvent.keyDown(field(), { key: 'Escape' })],
    ['the ✕', () => fireEvent.click(button('Borrar búsqueda'))],
  ])('goes back to the same day with %s', async (_, leave) => {
    await open()
    click('Día siguiente')
    await settle()
    await searchFor('carla')
    leave()
    await settle()
    expect(field()).toHaveValue('')
    expect([summary(), customers()]).toEqual(['mar 22 dic · 1 reserva · 6 personas', ['Rosa']])
  })

  it('does not start the next one with what this one found', async () => {
    await open()
    await searchFor('carla')
    await searchFor('')
    type('rosa')
    await settle()
    expect(customers()).toEqual([])
  })
})
