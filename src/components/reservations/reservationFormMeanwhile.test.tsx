import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { hours, reservation, table } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, chooseUser } from '@/test/orderView'
import { click, settle } from '@/test/renderApp'
import { chosenTables, field, fill, inForm, openChange, openNew, save, toggleTable, warnings } from '@/test/reservationForm'
import { openMenu, openReservations, rowOf, summary } from '@/test/reservationsView'

const RESERVATIONS = '/api/reservations'
const FIRST = '/api/reservations/1'
const TERRACE = { id: 4, name: 'Terraza', seats: 6 }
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

const error = () => inForm().queryAllByRole('alert').at(-1)?.textContent
const buttons = () =>
  within(field('Nota').form!).getAllByRole('button').map((b) => b.textContent).filter((text) => text && !/^(lun|mar)/.test(text))
const carla = { name: 'Carla', phone: '70712345', time: '20', people: '6' }

describe('changing a reservation', () => {
  it('starts from what it has, and saves it with its version', async () => {
    await openChange(backend, { note: 'cumpleaños' })
    expect(['Nombre del cliente', 'Teléfono', 'Hora', 'Personas', 'Nota'].map((label) => field(label).value)).toEqual([
      'Carla', '70712345', '20:00', '6', 'cumpleaños',
    ])
    expect(chosenTables()).toEqual(['Terraza'])
    fill({ time: '21' })
    await save()
    expect(backend.writes).toEqual([{
      method: 'PUT',
      path: FIRST,
      body: {
        version: 1, customerName: 'Carla', phone: '70712345', day: '2026-12-21', time: '21:00', people: 6, tableIds: [4], note: 'cumpleaños',
      },
    }])
    expect(rowOf(1)).toHaveTextContent(/^21:00/)
  })

  it('can be saved as it was, and gives the focus back to its ⋯', async () => {
    await openChange(backend)
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Más opciones: reserva de Carla' })).toHaveFocus())
  })

  it('can change only the note of one outside the hours, and no other time', async () => {
    backend.reservations.usual = hours({ dinner: null })
    await openChange(backend, { outsideHours: true })
    fill({ time: '21' })
    expect(field('Hora')).toBeInvalid()
    fill({ time: '20:00', note: 'silla para bebé' })
    expect(field('Hora')).toBeValid()
    expect(chosenTables()).toEqual(['Terraza'])
    await save()
    expect(backend.writes[0]!.body).toMatchObject({ time: '20:00', note: 'silla para bebé', tableIds: [4] })
  })

  it.each(['reservation_changed', 'reservation_not_editable'])('can only be closed after %s', async (code) => {
    await openChange(backend)
    fill({ note: 'otra' })
    backend.refuse('PUT', FIRST, 409, code)
    await save()
    expect(error()).toBe('Esta reserva cambió en otra ventana, así que no se guardó nada. Cierre y vuelva a abrirla.')
    expect(buttons()).toEqual(['Cerrar'])
    expect(field('Nota')).toHaveValue('otra')
  })

  it('says when its day is over meanwhile', async () => {
    await openChange(backend)
    backend.reservations.today = '2026-12-22'
    await announce('business_day.changed')
    expect(inForm().getByRole('alert')).toHaveTextContent('Ese día ya terminó. Elija otro día.')
    await save()
    expect(backend.writes).toEqual([])
  })

  it('stays in the results of a search', async () => {
    await openReservations(backend, reservation(1), reservation(2, { customerName: 'Rosa' }))
    fireEvent.change(screen.getByLabelText('Buscar por nombre o teléfono'), { target: { value: 'carla' } })
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)))
    await openMenu(1)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cambiar' }))
    await settle()
    fill({ time: '21' })
    await save()
    expect(summary()).toBe('1 reserva')
    expect(rowOf(1)).toHaveTextContent('21:00 · Cena')
  })
})

describe('what goes wrong with a new one', () => {
  it('sends the same key again when no answer came', async () => {
    await openNew(backend)
    fill(carla)
    backend.unreachable('POST', RESERVATIONS)
    await save()
    expect(error()).toMatch(/es posible que la reserva no se haya guardado/)
    expect(field('Nombre del cliente')).toHaveValue('Carla')
    backend.accept('POST', RESERVATIONS)
    await save()
    const keys = backend.writes.map(({ body }) => (body as { idempotencyKey: string }).idempotencyKey)
    expect(keys[1]).toBe(keys[0])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('goes on as a change when it had been saved already', async () => {
    await openNew(backend)
    fill({ ...carla, time: '21' })
    const saved = reservation(1)
    backend.reservations.all = [saved]
    backend.refuse('POST', RESERVATIONS, 409, 'reservation_key_used', { reservation: saved })
    await save()
    expect(error()).toBe('Esta reserva ya se había guardado antes de estos cambios. Guárdelos para actualizarla.')
    expect(buttons()).toEqual(['Guardar cambios', 'Volver'])
    await save()
    expect(backend.writes.at(-1)).toMatchObject({ method: 'PUT', path: FIRST, body: { version: 1, time: '21:00' } })
    expect(backend.reservations.all).toHaveLength(1)
  })

  it('names the table that was taken at the last moment', async () => {
    await openNew(backend)
    fill(carla)
    toggleTable('Terraza')
    toggleTable('Terraza')
    backend.reservations.all = [reservation(1)]
    backend.refuse('POST', RESERVATIONS, 409, 'reservation_table_unavailable', { tables: [TERRACE] })
    await save()
    expect(warnings()).toEqual(['Terraza ya no está libre a esa hora. Elija otra.'])
    expect(field('Nombre del cliente')).toHaveValue('Carla')
  })

  it('says that dinner was turned off meanwhile', async () => {
    await openNew(backend)
    fill(carla)
    backend.reservations.usual = hours({ dinner: null })
    backend.refuse('POST', RESERVATIONS, 409, 'reservation_outside_hours', { hours: hours({ dinner: null }) })
    await save()
    expect(field('Hora')).toHaveAccessibleDescription('A las 20:00 no se toman reservas. Ese día hay almuerzo de 11:00 a 16:00.')
  })

  it('asks who is working and keeps the form', async () => {
    await openNew(backend)
    fill(carla)
    backend.refuse('POST', RESERVATIONS, 403, 'session_required')
    await save()
    await waitFor(() => expect(screen.getAllByRole('dialog').at(-1)).toHaveTextContent('¿Quién está atendiendo?'))
    await chooseUser(/^Luis/)
    expect(field('Nombre del cliente')).toHaveValue('Carla')
    backend.accept('POST', RESERVATIONS)
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('what happens in another window', () => {
  it('drops a table that the user chose, and says which one', async () => {
    await openNew(backend)
    fill({ ...carla, people: '10' })
    toggleTable('Terraza')
    toggleTable('Mesa 1')
    backend.reservations.all = [reservation(1)]
    await announce('reservations.changed')
    expect([chosenTables(), warnings()]).toEqual([['Mesa 1'], ['Terraza ya no está libre a esa hora.']])
    expect(field('Personas')).toHaveValue('10')
  })

  it('says which suggested table was taken, and suggests another one', async () => {
    await openNew(backend)
    fill(carla)
    backend.reservations.all = [reservation(1)]
    await announce('reservations.changed')
    expect([chosenTables(), warnings()]).toEqual([['Mesa 2'], ['Terraza ya no está libre a esa hora.']])
    fill({ people: '4' })
    expect(warnings()).toEqual([])
  })

  it('offers a table that was just created', async () => {
    await openNew(backend)
    fill({ ...carla, people: '10' })
    backend.reservations.tables = [...backend.reservations.tables, table(5, 'Patio', { seats: 10 })]
    await announce('tables.changed')
    expect(chosenTables()).toEqual(['Patio'])
  })

  it('never offers the tables of the day before while another day loads', async () => {
    await openNew(backend)
    fill(carla)
    let answer: (response: Response) => void
    backend.answer('GET', RESERVATIONS, () => new Promise((resolve) => { answer = resolve }))
    click(/^Elegir el día/)
    await settle()
    click('martes 22 de diciembre')
    await settle()
    expect(inForm().queryAllByRole('checkbox')).toEqual([])
    await save()
    expect(backend.writes).toEqual([])
    await act(async () => answer(json(200, backend.reservations.day('2026-12-22'))))
    expect(chosenTables()).toEqual(['Terraza'])
  })
})
