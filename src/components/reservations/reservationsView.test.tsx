import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { hours, reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { button, click, settle } from '@/test/renderApp'
import { save } from '@/test/reservationForm'
import {
  actionsOf, customers, group, heading, inGroup, inRow, lunch, openMenu, entries, openReservations, rowOf, summary,
  TOMORROW, YESTERDAY,
} from '@/test/reservationsView'

let backend: FakeBackend
beforeEach(() => {
  // The dates have no year while it is the one of the laptop.
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), toFake: ['Date'] })
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function go(name: string) {
  click(name)
  await settle()
}

describe('the day', () => {
  it('says the day and its totals', async () => {
    await openReservations(
      backend,
      reservation(1),
      reservation(2, { people: 2, status: 'arrived' }),
      reservation(3, { people: null }),
      reservation(4, { people: 10, status: 'cancelled' }),
    )
    expect(heading()).toHaveTextContent('Reservas')
    expect(summary()).toBe('Hoy, lun 21 dic · 3 reservas · 8 personas · 1 sin número de personas')
  })

  it('has lunch and dinner, each with its hours and totals', async () => {
    await openReservations(
      backend,
      lunch(1, { people: 3 }), lunch(2, { people: 4 }),
      reservation(3, { people: 2 }), reservation(4, { people: 4 }), reservation(5, { people: 6 }),
    )
    expect(group('Almuerzo')).toHaveTextContent(/^Almuerzo11:00 a 16:002 reservas · 7 personas/)
    expect(group('Cena')).toHaveTextContent(/^Cena18:00 a 23:003 reservas · 12 personas/)
    expect(group('Almuerzo').compareDocumentPosition(group('Cena'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('says when a shift has none or is off', async () => {
    backend.reservations.usual = hours({ lunch: null })
    await openReservations(backend, reservation(1))
    expect(inGroup('Almuerzo').getByText('No se toman reservas para el almuerzo.')).toBeInTheDocument()
    backend.reservations.usual = hours()
    await announce('reservations.changed')
    expect(inGroup('Almuerzo').getByText('Sin reservas.')).toBeInTheDocument()
  })

  it('still shows what a shift that is off has, as outside the hours', async () => {
    backend.reservations.usual = hours({ dinner: null })
    await openReservations(backend, reservation(1, { outsideHours: true }))
    expect(group('Cena')).toHaveTextContent(/^CenaNo se toman más reservas1 reserva · 6 personas/)
    expect(inRow(1).getByText('Fuera de horario')).toBeInTheDocument()
  })

  it.each([
    ['nothing', () => {}, 'No hay reservas para hoy.', true],
    ['both shifts off', () => { backend.reservations.usual = hours({ lunch: null, dinner: null }) }, 'No se toman reservas este día.', false],
    ['no tables', () => { backend.reservations.tables = [] }, 'Primero hay que agregar las mesas.', false],
  ])('says so with %s', async (_, prepare, text, offersNew) => {
    prepare()
    await openReservations(backend)
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nueva reserva' }) !== null).toBe(offersNew)
  })

  it('offers no reservation on a past day without any', async () => {
    await openReservations(backend)
    await go('Día anterior')
    expect(screen.getByText('No hay reservas para este día.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nueva reserva' })).not.toBeInTheDocument()
  })

  it('offers to try again when it can not be loaded', async () => {
    backend.unreachable('GET', '/api/reservations')
    await openReservations(backend, reservation(1))
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar las reservas de este día.')
    backend.accept('GET', '/api/reservations')
    click('Reintentar')
    await waitFor(() => expect(customers()).toEqual(['Carla']))
  })

  it('says who gave the day its own hours', async () => {
    const by = { changedBy: { id: 2, name: 'Ana' }, changedAt: new Date(2026, 11, 20, 15, 30).toISOString() }
    backend.reservations.own['2026-12-21'] = { hours: hours({ dinner: null }), by }
    await openReservations(backend)
    expect(screen.getByText('Horario propio de este día. Lo cambió Ana el 20 dic, 15:30.')).toBeInTheDocument()
  })
})

describe('another day', () => {
  it('is reached with the buttons and the calendar', async () => {
    await openReservations(backend, reservation(1, { businessDay: TOMORROW, customerName: 'Rosa' }))
    await go('Día siguiente')
    expect([summary(), customers()]).toEqual(['mar 22 dic · 1 reserva · 6 personas', ['Rosa']])
    await go('Hoy')
    expect(summary()).toBe('Hoy, lun 21 dic')
    click(/^Elegir el día/)
    await settle()
    click('jueves 31 de diciembre')
    await settle()
    expect(summary()).toBe('jue 31 dic')
  })

  it('is never shown under the date of another', async () => {
    await openReservations(backend, reservation(1), reservation(2, { businessDay: TOMORROW, customerName: 'Rosa' }))
    let answer: (response: Response) => void
    backend.answer('GET', '/api/reservations', () => new Promise((resolve) => { answer = resolve }))
    await go('Día siguiente')
    expect([summary(), customers()]).toEqual(['Hoy, lun 21 dic · 1 reserva · 6 personas', ['Carla']])
    await act(async () => answer(json(200, backend.reservations.day(TOMORROW))))
    expect([summary(), customers()]).toEqual(['mar 22 dic · 1 reserva · 6 personas', ['Rosa']])
  })

  it('is the new one by itself when the business day starts', async () => {
    await openReservations(backend, reservation(1, { businessDay: TOMORROW, customerName: 'Rosa' }))
    backend.reservations.today = TOMORROW
    await announce('business_day.changed')
    expect([summary(), customers()]).toEqual(['Hoy, mar 22 dic · 1 reserva · 6 personas', ['Rosa']])
  })
})

describe('a reservation', () => {
  it('says everything it has', async () => {
    const note = 'x'.repeat(200)
    await openReservations(backend, reservation(1, { note, tables: [{ id: 1, name: 'Mesa 1', seats: 4 }, { id: 4, name: 'Terraza', seats: 6 }] }))
    const texts = ['20:00', 'Carla', '70712345 · tomada por Ana', note, 'Mesa 1, Terraza', 'Reservada']
    for (const text of texts) expect(inRow(1).getByText(text)).toBeInTheDocument()
  })

  it('has the date of the calendar after midnight, in its night', async () => {
    await openReservations(
      backend,
      reservation(1, { startsAt: '2026-12-21T23:00' }),
      reservation(2, { startsAt: '2026-12-22T00:30', customerName: 'Rosa', people: null }),
    )
    expect(customers()).toEqual(['Carla', 'Rosa'])
    expect(rowOf(2)).toHaveTextContent(/^00:30mar 22 dic/)
    expect(rowOf(1)).toHaveTextContent(/^23:00Carla/)
    expect(inRow(2).getAllByText('Sin dato')[0]).toBeInTheDocument()
  })

  it.each([
    ['no_show', 'No vino'],
    ['cancelled', 'Cancelada'],
  ] as const)('stays in its place, muted, as %s', async (status, text) => {
    await openReservations(backend, reservation(1, { status }), reservation(2, { startsAt: '2026-12-21T21:00' }))
    expect(inRow(1).getByText(text, { selector: '[data-badge]' })).toBeInTheDocument()
    expect(rowOf(1)).toHaveClass('text-muted-foreground')
    expect(rowOf(2)).not.toHaveClass('text-muted-foreground')
  })
})

describe('a reservation that was moved to another day', () => {
  it('is brought into view once that day has loaded', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    await openReservations(backend, reservation(1))
    await openMenu(1)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cambiar' }))
    await settle()
    click(/^Elegir el día/)
    await settle()
    await go('martes 22 de diciembre')
    const late: (() => void)[] = []
    backend.answer('GET', '/api/reservations', (_body, _headers, day) =>
      new Promise((resolve) => late.push(() => resolve(json(200, backend.reservations.day(day))))))
    await save()
    expect(rowOf(1)).not.toHaveClass('animate-locate')
    expect(scroll).not.toHaveBeenCalled()

    await act(async () => late.forEach((answer) => answer()))
    expect(summary()).toBe('mar 22 dic · 1 reserva · 6 personas')
    expect(rowOf(1)).toHaveClass('animate-locate')
    expect(scroll.mock.contexts).toEqual([rowOf(1)])
  })
})

describe('what can be done with a reservation', () => {
  const CHANGE = ['Cambiar', 'No vino', 'Cancelar reserva']
  it.each([
    [YESTERDAY, 'booked', ['Llegó', '⋯'], ['No vino', 'Cancelar reserva']],
    ['2026-12-21', 'booked', ['Llegó', '⋯'], CHANGE],
    [TOMORROW, 'booked', ['⋯'], ['Cambiar', 'Cancelar reserva']],
    [YESTERDAY, 'arrived', [], []],
    ['2026-12-21', 'arrived', ['Empezar pedido'], []],
    [YESTERDAY, 'no_show', [], []],
    ['2026-12-21', 'no_show', ['Llegó'], []],
    ['2026-12-21', 'cancelled', [], []],
    [TOMORROW, 'cancelled', [], []],
  ] as const)('on %s as %s', async (businessDay, status, buttons, menu) => {
    await openReservations(backend, reservation(1, { businessDay, status }))
    if (businessDay === YESTERDAY) await go('Día anterior')
    if (businessDay === TOMORROW) await go('Día siguiente')
    expect(actionsOf(1)).toEqual(buttons)
    if (menu.length > 0) await openMenu(1)
    expect(entries()).toEqual(menu)
  })

  it('names the customer for a screen reader', async () => {
    await openReservations(backend, reservation(1))
    expect(button('Llegó: reserva de Carla')).toBeInTheDocument()
    fireEvent.click(button('Más opciones: reserva de Carla'))
  })
})
