import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DiningTable } from '@/lib/diningTables'
import { FakeBackend, json } from '@/test/fakeBackend'
import { table } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import {
  button, click, goTo, layOutRows, moveWithKeys, nav, openManage, renderApp, row, rows, settle, type,
} from '@/test/renderApp'

const PATH = '/api/tables'
let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Mesas')
  await settle()
}
const dialog = () => screen.queryByRole('dialog')
const inDialog = () => within(screen.getByRole('dialog'))
const name = () => screen.getByLabelText('Nombre')
const seats = () => screen.getByLabelText('Lugares')
const toast = () => screen.getAllByRole('status').map((s) => s.textContent).join('')
const names = () => rows().map((r) => within(r).getAllByRole('cell')[1]!.textContent)

/** Accepts a change that turns the tables into `next`. */
function accept(method: string, path: string, id: number, next: DiningTable[]) {
  backend.answer(method, path, () => {
    backend.reservations.tables = next
    return json(method === 'POST' ? 201 : 200, { id })
  })
}
const with1 = (changes: Partial<DiningTable>) => backend.reservations.tables.map((t) => (t.id === 1 ? { ...t, ...changes } : t))

describe('table list', () => {
  it('goes between Categorías and Empleados', async () => {
    await open()
    expect(within(nav()).getAllByRole('button').slice(1).map((b) => b.textContent)).toEqual([
      'Productos', 'Categorías', 'Mesas', 'Empleados', 'Ventas', 'Talonarios', 'Copias de seguridad', 'Ajustes',
    ])
  })

  it('shows every table with its seats and the Oculta tag', async () => {
    await open()
    expect(names()).toEqual(['Mesa 1', 'Mesa 2', 'Mesa 9Oculta', 'Terraza'])
    expect(row('Mesa 2').getByText('8 lugares')).toBeInTheDocument()
    expect(screen.getByText('4 mesas')).toBeInTheDocument()
  })

  it('says what they are for when there is none', async () => {
    backend.reservations.tables = []
    await open()
    expect(screen.getByText('Todavía no hay mesas.')).toBeInTheDocument()
    expect(screen.getByText(/Hacen falta para tomar reservas/)).toBeInTheDocument()
    click('Nueva mesa')
    expect(dialog()).toBeInTheDocument()
  })

  it('offers to try again when they can not be loaded', async () => {
    backend.unreachable('GET', PATH)
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar las mesas.')
    expect(screen.queryByRole('button', { name: 'Nueva mesa' })).not.toBeInTheDocument()
    backend.accept('GET', PATH)
    click('Reintentar')
    await waitFor(() => expect(rows()).toHaveLength(4))
  })

  it('follows a change in another window', async () => {
    await open()
    backend.reservations.tables = with1({ name: 'Patio' })
    await act(async () => FakeSocket.latest().receive({ seq: 1, type: 'tables.changed' }))
    await waitFor(() => expect(names()[0]).toBe('Patio'))
  })
})

describe('table form', () => {
  it('creates a table with one request, and marks it', async () => {
    await open()
    click('Nueva mesa')
    expect(name()).toHaveFocus()
    expect(inDialog().queryByRole('switch')).not.toBeInTheDocument()
    type('Nombre', '  Patio ')
    type('Lugares', '6')
    accept('POST', PATH, 5, [...backend.reservations.tables, table(5, 'Patio', { seats: 6 })])
    click('Crear mesa')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([{ method: 'POST', path: PATH, body: { name: 'Patio', seats: 6 } }])
    expect(names()).toContain('Patio')
    expect(rows()[4]).toHaveClass('animate-locate')
    expect(toast()).toBe('Mesa «Patio» creada')
  })

  it.each([
    ['the name', () => type('Nombre', 'Patio'), { name: 'Patio' }, 'Mesa «Patio» guardada'],
    ['the seats', () => type('Lugares', '10'), { seats: 10 }, 'Mesa «Mesa 1» guardada'],
    ['the visibility', () => fireEvent.click(inDialog().getByRole('switch')), { active: false }, 'Mesa «Mesa 1» oculta'],
  ])('sends only %s when only that was edited', async (_, edit, body, message) => {
    await open()
    click('Editar Mesa 1')
    expect(name()).toHaveValue('Mesa 1')
    expect(seats()).toHaveValue('4')
    edit()
    accept('PATCH', `${PATH}/1`, 1, with1(body))
    click('Guardar cambios')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toEqual([{ method: 'PATCH', path: `${PATH}/1`, body }])
    expect(toast()).toBe(message)
  })

  it('shows a hidden table again', async () => {
    await open()
    click('Editar Mesa 9')
    fireEvent.click(inDialog().getByRole('switch'))
    accept('PATCH', `${PATH}/3`, 3, backend.reservations.tables.map((t) => ({ ...t, active: true })))
    click('Guardar cambios')
    await waitFor(() => expect(toast()).toBe('Mesa «Mesa 9» visible de nuevo'))
  })

  it('sends nothing when nothing was edited', async () => {
    await open()
    click('Editar Mesa 1')
    click('Guardar cambios')
    expect(dialog()).not.toBeInTheDocument()
    expect(backend.writes).toEqual([])
  })

  it('says everything that is missing, with the focus on the first', async () => {
    await open()
    click('Nueva mesa')
    type('Nombre', '   ')
    click('Crear mesa')
    expect(name()).toHaveAccessibleDescription('Escriba el nombre de la mesa.')
    expect(seats()).toHaveAccessibleDescription('Los lugares van de 1 a 50, sin decimales.')
    expect(name()).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it.each(['0', '51', '2.5', '-3', 'seis', ''])('does not take «%s» as seats', async (typed) => {
    await open()
    click('Nueva mesa')
    type('Nombre', 'Patio')
    type('Lugares', typed)
    click('Crear mesa')
    expect(seats()).toBeInvalid()
    expect(seats()).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it('shows a taken name at the field and keeps what was typed', async () => {
    await open()
    click('Nueva mesa')
    type('Nombre', 'TERRAZA')
    type('Lugares', '2')
    backend.refuse('POST', PATH, 409, 'table_name_taken')
    click('Crear mesa')
    await settle()
    expect(name()).toHaveAccessibleDescription('Ya hay otra mesa con ese nombre.')
    expect(name()).toHaveValue('TERRAZA')
    expect(name()).toHaveFocus()
    expect(seats()).toHaveValue('2')
  })

  it('says the first day that keeps a table from being hidden', async () => {
    await open()
    click('Editar Mesa 1')
    fireEvent.click(inDialog().getByRole('switch'))
    const day = `${new Date().getFullYear()}-12-26`
    backend.refuse('PATCH', `${PATH}/1`, 409, 'table_has_reservations', { day })
    click('Guardar cambios')
    await settle()
    expect(inDialog().getByRole('alert')).toHaveTextContent(
      /^Está reservada para el \p{L}{3} 26 dic\. Primero cambie de mesa sus reservas\.$/u,
    )
    expect(inDialog().getByRole('switch')).toHaveFocus()
    expect(button('Guardar cambios')).toBeEnabled()
  })

  it('keeps what was typed after any other failure', async () => {
    await open()
    click('Nueva mesa')
    type('Nombre', 'Patio')
    type('Lugares', '6')
    backend.unreachable('POST', PATH)
    click('Crear mesa')
    expect(await inDialog().findByRole('alert')).toHaveTextContent('No hay conexión')
    expect([name(), seats()].map((field) => (field as HTMLInputElement).value)).toEqual(['Patio', '6'])
  })

  it('stays open when clicking outside', async () => {
    await open()
    click('Nueva mesa')
    type('Nombre', 'Patio')
    await userEvent.setup({ pointerEventsCheck: 0 }).click(document.querySelector('[data-slot="dialog-overlay"]')!)
    expect(name()).toHaveValue('Patio')
  })

  it('creates one table with a double click', async () => {
    await open()
    click('Nueva mesa')
    type('Nombre', 'Patio')
    type('Lugares', '6')
    accept('POST', PATH, 5, [...backend.reservations.tables, table(5, 'Patio')])
    const form = button('Crear mesa').closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(backend.writes).toHaveLength(1)
  })
})

describe('table order', () => {
  let undo: () => void
  beforeEach(() => {
    undo = layOutRows()
  })
  afterEach(() => undo())

  it('is changed with the keyboard and saved on drop', async () => {
    await open()
    const [one, two, hidden, terrace] = backend.reservations.tables
    accept('POST', `${PATH}/4/move`, 4, [one!, two!, terrace!, hidden!])
    await moveWithKeys('Terraza', -1)
    expect(backend.writes).toEqual([{ method: 'POST', path: `${PATH}/4/move`, body: { beforeId: 3 } }])
    await waitFor(() => expect(names()).toEqual(['Mesa 1', 'Mesa 2', 'Terraza', 'Mesa 9Oculta']))
  })

  it('goes back with an alert when it can not be saved', async () => {
    await open()
    backend.unreachable('POST', `${PATH}/4/move`)
    await moveWithKeys('Terraza', -1)
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión')
    expect(names()).toEqual(['Mesa 1', 'Mesa 2', 'Mesa 9Oculta', 'Terraza'])
  })
})
