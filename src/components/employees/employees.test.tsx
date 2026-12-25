import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessData } from '@/lib/access'
import { FakeBackend, MANAGER_PIN, employee, json, sampleAccess } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  button, click, front, goTo, inFront, openManage, press, reduceMotion, renderApp, row, rows, settle, type,
} from '@/test/renderApp'

const PATH = '/api/employees'
const CODE = 'K7QF-9XHM-2RTW'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
  backend.access = sampleAccess()
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
  if (backend.access.hasManager) await press(MANAGER_PIN)
  goTo('Empleados')
}
const dialog = () => screen.queryByRole('dialog')
/** Accepts a save that leaves the access data as `next`. */
function accept(method: string, path: string, id: number, next: Partial<AccessData>, extra = {}) {
  backend.answer(method, path, () => {
    backend.access = { ...backend.access, ...next }
    return json(method === 'POST' ? 201 : 200, { id, access: backend.access, ...extra })
  })
}
const toast = () => screen.getAllByRole('status').map((s) => s.textContent).join('')
const setPin = (pin: string, repeat = pin) => {
  type(/^PIN/, pin)
  type('Repita el PIN', repeat)
}

describe('Empleados', () => {
  it('lists everyone in the order it gets, with role, PIN and the Inactivo tag', async () => {
    backend.access.employees.push(employee(4, 'Bruno', { active: false }))
    await open()
    expect(rows().map((r) => within(r).getAllByRole('cell').slice(0, 3).map((c) => c.textContent))).toEqual([
      ['Ana', 'Recepción', 'Con PIN'],
      ['Luis', 'Recepción', 'Sin PIN'],
      ['Marcelo', 'Encargado', 'Con PIN'],
      ['BrunoInactivo', 'Recepción', 'Sin PIN'],
    ])
    expect(screen.getByText('4 empleados')).toBeInTheDocument()
  })

  it('says that the list can not be loaded and tries again', async () => {
    backend.unreachable('GET', '/api/access')
    await renderApp(backend)
    fireEvent.click(inFront().getByRole('button', { name: 'Administrar' }))
    await settle()
    await press(MANAGER_PIN)
    goTo('Empleados')
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la lista de empleados.')
    backend.answer('GET', '/api/access', () => json(200, backend.access))
    click('Reintentar')
    await settle()
    expect(rows()).toHaveLength(3)
  })
})

describe('the first manager', () => {
  beforeEach(() => {
    backend = new FakeBackend()
  })

  it('has a fixed role, and creating them removes the notice and shows the code once', async () => {
    await open()
    expect(screen.getByText('Todavía no hay empleados.')).toBeInTheDocument()
    click('Crear encargado')
    expect(dialog()).toHaveTextContent('Encargado. El primer empleado siempre es un encargado.')
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    type('Nombre', ' Marcelo ')
    fireEvent.click(inFront().getByRole('button', { name: 'Crear encargado' }))
    expect(screen.getByLabelText(/^PIN/)).toHaveAccessibleDescription('Un encargado necesita un PIN.')

    setPin('1111')
    accept(
      'POST', PATH, 1,
      { employees: [employee(1, 'Marcelo', { role: 'manager', hasPin: true })], hasManager: true },
      { recoveryCode: CODE },
    )
    fireEvent.click(inFront().getByRole('button', { name: 'Crear encargado' }))
    await settle()
    expect(backend.writes).toEqual([
      { method: 'POST', path: PATH, body: { name: 'Marcelo', role: 'manager', pin: '1111' } },
    ])
    expect(front()).toHaveTextContent(CODE)
    click('Ya lo anoté')
    expect(dialog()).not.toBeInTheDocument()
    expect(screen.queryByText('Administrar no está protegido.')).not.toBeInTheDocument()
    expect(rows()).toHaveLength(1)

    click('Volver a pedidos')
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
  })

  it('can be created from any section', async () => {
    await open()
    goTo('Ajustes')
    click('Crear encargado')
    expect(within(front()).getByRole('heading')).toHaveTextContent('Crear encargado')
  })
})

describe('employee form', () => {
  it('creates a receptionist without a PIN, once however fast the clicks are', async () => {
    await open()
    click('Nuevo empleado')
    expect(screen.getByLabelText('Recepción')).toBeChecked()
    type('Nombre', 'Rosa')
    accept('POST', PATH, 5, { employees: [...backend.access.employees, employee(5, 'Rosa')] })
    const create = button('Crear empleado')
    fireEvent.click(create)
    fireEvent.click(create)
    await settle()
    expect(backend.writes).toEqual([
      { method: 'POST', path: PATH, body: { name: 'Rosa', role: 'receptionist' } },
    ])
    expect(dialog()).not.toBeInTheDocument()
    expect(toast()).toContain('Rosa ya puede usar la aplicación')
    expect(row('Rosa')).toBeTruthy()
  })

  it('refuses a missing name, a short PIN and PINs that differ', async () => {
    await open()
    click('Nuevo empleado')
    click('Crear empleado')
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Escriba el nombre del empleado.')
    type('Nombre', 'Rosa')
    setPin('12a')
    expect(screen.getByLabelText(/^PIN/)).toHaveValue('12')
    expect(screen.getByLabelText(/^PIN/)).toHaveAttribute('type', 'password')
    click('Crear empleado')
    expect(screen.getByLabelText(/^PIN/)).toHaveAccessibleDescription('El PIN debe tener 4 dígitos.')
    setPin('1234', '1235')
    click('Crear empleado')
    expect(screen.getByLabelText('Repita el PIN')).toHaveAccessibleDescription('Los PIN no coinciden.')
    expect(backend.writes).toEqual([])
  })

  it('shows a taken name at the name and keeps everything', async () => {
    await open()
    click('Nuevo empleado')
    type('Nombre', 'ana')
    setPin('0042')
    backend.refuse('POST', PATH, 409, 'employee_name_taken')
    click('Crear empleado')
    await settle()
    const name = screen.getByLabelText('Nombre')
    expect(name).toHaveAccessibleDescription('Ya hay un empleado activo con ese nombre.')
    expect(name).toHaveFocus()
    expect(name).toHaveValue('ana')
    expect(screen.getByLabelText(/^PIN/)).toHaveValue('0042')
  })

  it.each([
    ['role', () => fireEvent.click(screen.getByLabelText('Recepción')), 'group'],
    ['active', () => fireEvent.click(screen.getByLabelText('Activo')), undefined],
  ])('explains at the %s that a manager has to remain', async (_, change, role) => {
    await open()
    click('Editar Marcelo')
    change()
    backend.refuse('PATCH', `${PATH}/1`, 409, 'last_manager')
    click('Guardar cambios')
    await settle()
    const text = 'Tiene que quedar al menos un encargado activo.'
    expect(screen.getByRole('alert')).toHaveTextContent(text)
    if (role) expect(screen.getByRole(role)).toHaveAccessibleDescription(text)
    else expect(screen.getByRole('alert').parentElement).toContainElement(screen.getByLabelText('Activo'))
  })

  it.each([
    ['the name', () => type('Nombre', 'Ana Rojas'), { name: 'Ana Rojas' }],
    ['the PIN', () => setPin('4444'), { pin: '4444' }],
    ['the role', () => fireEvent.click(screen.getByLabelText('Encargado')), { role: 'manager' }],
    ['no PIN any more', () => fireEvent.click(screen.getByLabelText('Quitar el PIN')), { pin: null }],
    ['inactive', () => fireEvent.click(screen.getByLabelText('Activo')), { active: false }],
  ])('sends only %s when that was edited', async (_, change, body) => {
    await open()
    click('Editar Ana')
    change()
    accept('PATCH', `${PATH}/2`, 2, {})
    click('Guardar cambios')
    await settle()
    expect(backend.writes).toEqual([{ method: 'PATCH', path: `${PATH}/2`, body }])
    expect(dialog()).not.toBeInTheDocument()
  })

  it('sends nothing when nothing was edited', async () => {
    await open()
    click('Editar Ana')
    click('Guardar cambios')
    expect(dialog()).not.toBeInTheDocument()
    expect(backend.writes).toEqual([])
  })

  it('needs a PIN to make a manager of someone without one', async () => {
    await open()
    click('Editar Luis')
    expect(screen.queryByLabelText('Quitar el PIN')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Encargado'))
    click('Guardar cambios')
    expect(screen.getByLabelText(/^PIN/)).toHaveAccessibleDescription('Un encargado necesita un PIN.')
    setPin('5555')
    accept('PATCH', `${PATH}/3`, 3, {})
    click('Guardar cambios')
    await settle()
    expect(backend.writes.map((c) => c.body)).toEqual([{ role: 'manager', pin: '5555' }])
  })

  it('does not offer to remove a manager PIN', async () => {
    await open()
    click('Editar Marcelo')
    expect(screen.queryByLabelText('Quitar el PIN')).not.toBeInTheDocument()
  })

  it('deactivates and reactivates', async () => {
    await open()
    const [ana, ...others] = backend.access.employees
    click('Editar Ana')
    fireEvent.click(screen.getByLabelText('Activo'))
    accept('PATCH', `${PATH}/2`, 2, { employees: [...others, { ...ana!, active: false }] })
    click('Guardar cambios')
    await settle()
    expect(row('Inactivo')).toBeTruthy()
    expect(toast()).toContain('Ana ya no aparece')

    click('Editar Ana')
    expect(screen.getByLabelText('Activo')).not.toBeChecked()
    fireEvent.click(screen.getByLabelText('Activo'))
    accept('PATCH', `${PATH}/2`, 2, { employees: [ana!, ...others] })
    click('Guardar cambios')
    await settle()
    expect(backend.writes.map((c) => c.body)).toEqual([{ active: false }, { active: true }])
    expect(screen.queryByText('Inactivo')).not.toBeInTheDocument()
  })
})
