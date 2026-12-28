import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { hours, reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { said } from '@/test/orderView'
import { button, click, settle, type } from '@/test/renderApp'
import { chosenTables, field, fill, inForm, openNew, save, toggleTable, warnings } from '@/test/reservationForm'
import { customers, openReservations, rowOf, summary, TOMORROW, YESTERDAY } from '@/test/reservationsView'

const RESERVATIONS = '/api/reservations'
let backend: FakeBackend
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), toFake: ['Date'] })
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const readBack = () => inForm().getAllByRole('status')[0]!.textContent
const offered = () => inForm().queryAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))

describe('the form of a new reservation', () => {
  it('sends what was typed, and shows it in its day', async () => {
    await openNew(backend)
    click(/^Elegir el día: lun 21 dic/)
    await settle()
    expect(screen.queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
    click('sábado 26 de diciembre')
    await settle()
    fill({ name: 'Carla', phone: '70712345', time: '20', people: '6', note: 'cumpleaños' })
    expect(chosenTables()).toEqual(['Terraza'])
    await save()
    expect(backend.writes).toEqual([{
      method: 'POST',
      path: RESERVATIONS,
      body: {
        customerName: 'Carla', phone: '70712345', day: '2026-12-26', time: '20:00', people: 6, tableIds: [4], note: 'cumpleaños',
        idempotencyKey: expect.stringMatching(/^[0-9a-f]{32}$/),
      },
    }])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(summary()).toBe('sáb 26 dic · 1 reserva · 6 personas')
    expect(rowOf(1)).toHaveClass('animate-locate')
    expect(said()).toContain('Reserva de Carla tomada')
  })

  it('says everything that is missing, with the focus on the first', async () => {
    await openNew(backend)
    await save()
    expect(field('Nombre del cliente')).toHaveAccessibleDescription('Escriba el nombre del cliente.')
    expect(field('Teléfono')).toHaveAccessibleDescription('Escriba el teléfono, con al menos 7 números.')
    expect(field('Hora')).toHaveAccessibleDescription('Escriba una hora como 20:00.')
    expect(field('Nombre del cliente')).toHaveFocus()
    expect(backend.writes).toEqual([])
    type('Nombre del cliente', 'C')
    expect(field('Nombre del cliente')).toBeValid()
  })

  it('says that a table is missing when the user took it away', async () => {
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345', time: '20' })
    toggleTable('Mesa 1')
    await save()
    expect(inForm().getByRole('alert')).toHaveTextContent('Elija al menos una mesa.')
    expect(backend.writes).toEqual([])
  })

  it('reads the day and the time back', async () => {
    await openNew(backend)
    expect(readBack()).toBe('lunes 21 de diciembre')
    fill({ time: '20' })
    expect(readBack()).toBe('lunes 21 de diciembre, 20:00 · Cena')
    fill({ time: '1330' })
    expect(readBack()).toBe('lunes 21 de diciembre, 13:30 · Almuerzo')
  })

  it('reads back the date of the calendar after midnight', async () => {
    backend.reservations.usual = hours({ dinner: ['18:00', '01:00'] })
    await openNew(backend)
    fill({ time: '00:30' })
    expect(readBack()).toBe('martes 22 de diciembre, 00:30 · CenaEs la noche del lunes 21 de diciembre.')
  })

  it('chooses the day with only the keyboard', async () => {
    await openNew(backend)
    click(/^Elegir el día/)
    await settle()
    expect(button('lunes 21 de diciembre')).toHaveFocus()
    fireEvent.keyDown(button('lunes 21 de diciembre'), { key: 'ArrowRight' })
    expect(button('martes 22 de diciembre')).toHaveFocus()
    fireEvent.click(button('martes 22 de diciembre'))
    await settle()
    expect(readBack()).toBe('martes 22 de diciembre')
    expect(button(/^Elegir el día/)).toHaveFocus()
  })

  it('says when the time has passed, and saves it', async () => {
    vi.setSystemTime(new Date(2026, 11, 21, 20, 15))
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345', time: '20' })
    expect(inForm().getByText('Esa hora ya pasó. Puede guardarla igual.')).toBeInTheDocument()
    await save()
    expect(backend.writes).toHaveLength(1)
  })

  it('says the hours of the day for a time outside them, and sends nothing', async () => {
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345', time: '8' })
    expect(field('Hora')).toHaveAccessibleDescription(
      'A las 08:00 no se toman reservas. Ese día hay almuerzo de 11:00 a 16:00 y cena de 18:00 a 23:00.',
    )
    expect(offered()).toEqual([])
    await save()
    expect(field('Hora')).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it('says nothing about a time that is half typed', async () => {
    await openNew(backend)
    for (const typed of ['2', '20', '20:', '20:0', '20:00']) {
      fill({ time: typed })
      expect(field('Hora')).toBeValid()
    }
    fill({ time: '20:3' })
    fireEvent.blur(field('Hora'))
    await save()
    expect(field('Hora')).toHaveAccessibleDescription('Escriba una hora como 20:00.')
  })

  it('says that a closed day takes no reservations', async () => {
    const by = { changedBy: { id: 2, name: 'Ana' }, changedAt: new Date().toISOString() }
    backend.reservations.own[TOMORROW] = { hours: hours({ lunch: null, dinner: null }), by }
    await openNew(backend)
    click(/^Elegir el día/)
    await settle()
    click('martes 22 de diciembre')
    await settle()
    fill({ name: 'Carla', phone: '70712345', time: '20' })
    expect(inForm().getByRole('alert')).toHaveTextContent('Ese día no se toman reservas. Elija otro día.')
    await save()
    expect(backend.writes).toEqual([])
  })

  it('is for today when a past day is in view', async () => {
    await openReservations(backend, reservation(1, { businessDay: YESTERDAY }))
    click('Día anterior')
    await settle()
    click('Nueva reserva')
    await settle()
    expect(readBack()).toBe('lunes 21 de diciembre')
  })

  it('empties the search and goes to the day of the new one', async () => {
    await openReservations(backend, reservation(1, { customerName: 'Rosa' }))
    type('Buscar por nombre o teléfono', 'zoila')
    click('Nueva reserva')
    await settle()
    fill({ name: 'Carla', phone: '70712345', time: '13' })
    await save()
    expect(screen.getByLabelText('Buscar por nombre o teléfono')).toHaveValue('')
    expect(customers()).toEqual(['Carla', 'Rosa'])
  })

  it('saves once with a double click', async () => {
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345', time: '20' })
    const form = button('Reservar').closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await settle()
    expect(backend.writes).toHaveLength(1)
  })

  it.each(['Volver', 'Reservar'])('gives the focus back to its button after %s', async (name) => {
    await openReservations(backend, reservation(1))
    act(() => button('Nueva reserva').focus())
    click('Nueva reserva')
    await settle()
    fill({ name: 'Rosa', phone: '70712345', time: '13' })
    click(name)
    await settle()
    await vi.waitFor(() => expect(button('Nueva reserva')).toHaveFocus())
  })

  it('stays open when clicking outside', async () => {
    await openNew(backend)
    fill({ name: 'Carla' })
    await userEvent.setup({ pointerEventsCheck: 0 }).click(document.querySelector('[data-slot="dialog-overlay"]')!)
    expect(field('Nombre del cliente')).toHaveValue('Carla')
  })
})

describe('the tables of the form', () => {
  it('wait for the time', async () => {
    await openNew(backend)
    expect(inForm().getByText('Primero escriba la hora.')).toBeInTheDocument()
    expect(offered()).toEqual([])
  })

  it('are only the ones that nobody has for that shift', async () => {
    await openNew(backend, reservation(1))
    fill({ time: '20' })
    expect(offered()).toEqual(['Mesa 1, 4 lugares', 'Mesa 2, 8 lugares'])
    fill({ time: '13' })
    expect(offered()).toEqual(['Mesa 1, 4 lugares', 'Mesa 2, 8 lugares', 'Terraza, 6 lugares'])
  })

  it('can be several, and say how many seats are missing', async () => {
    await openNew(backend)
    fill({ time: '20', people: '14' })
    expect(inForm().getByText('Ninguna mesa libre tiene 14 lugares: elija más de una.')).toBeInTheDocument()
    toggleTable('Mesa 2')
    expect(inForm().getByText('Faltan 6 lugares.')).toBeInTheDocument()
    toggleTable('Terraza')
    expect(inForm().getByText('Caben todos: 14 lugares.')).toBeInTheDocument()
    fill({ name: 'Carla', phone: '70712345' })
    await save()
    expect(backend.writes[0]!.body).toMatchObject({ tableIds: [2, 4], people: 14 })
  })

  it('say when none is left, and that lunch may have some', async () => {
    const all = backend.reservations.tables.map(({ id, name, seats }) => ({ id, name, seats }))
    await openNew(backend, reservation(1, { tables: all }))
    fill({ name: 'Rosa', phone: '70712345', time: '20' })
    expect(warnings()).toEqual(['No queda ninguna mesa para esa cena. Pruebe otro día o el almuerzo.'])
    await save()
    expect(backend.writes).toEqual([])
    fill({ time: '13' })
    await save()
    expect(backend.writes).toHaveLength(1)
  })

  it('say which one is lost with another time', async () => {
    await openNew(backend, reservation(1, { tables: [{ id: 1, name: 'Mesa 1', seats: 4 }] }))
    fill({ time: '13' })
    toggleTable('Mesa 1')
    toggleTable('Mesa 1')
    fill({ time: '20' })
    expect(chosenTables()).toEqual([])
    expect(warnings()).toEqual(['Mesa 1 ya no está libre a esa hora. Elija otra.'])
  })
})
