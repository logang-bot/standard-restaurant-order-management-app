import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessData } from '@/lib/access'
import { FakeBackend, json, sampleAccess } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  click, front, goTo, inFront, openManage, renderApp, settle, type,
} from '@/test/renderApp'

const PATH = '/api/access/settings'
const NEW_CODE = '/api/access/recovery-code'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
  backend.access = sampleAccess()
  backend.answer('PUT', PATH, () => {
    backend.access = { ...backend.access, ...(backend.calls.at(-1)!.body as Partial<AccessData>) }
    return json(200, backend.access)
  })
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  await renderApp(backend)
  await openManage()
  goTo('Ajustes')
}
const requirePin = () => screen.getByLabelText('Pedir PIN para usar la aplicación')
const idleLock = () => screen.getByLabelText('Bloquear cuando nadie la usa')
const saveIn = async (form: string) => {
  fireEvent.click(within(screen.getByRole('form', { name: form })).getByRole('button', { name: 'Guardar' }))
  await settle()
}
const save = () => saveIn('PIN de los empleados')

describe('restaurant name', () => {
  const RESTAURANT = '/api/restaurant'
  const field = () => screen.getByLabelText('Nombre del restaurante')
  const saveName = () => saveIn('Restaurante')
  const changedElsewhere = async (name: string) => {
    backend.restaurant = { name, hasData: true }
    await act(async () => FakeSocket.latest().receive({ seq: 1, type: 'restaurant.changed' }))
    await settle()
  }

  it('is changed and confirmed', async () => {
    await open()
    await settle()
    expect(field()).toHaveValue('Pensión Doña Rosa')
    type('Nombre del restaurante', ' Sabor Paceño ')
    await saveName()
    expect(backend.writes).toEqual([{ method: 'PUT', path: RESTAURANT, body: { name: 'Sabor Paceño' } }])
    expect(screen.getAllByRole('status').map((s) => s.textContent).join('')).toContain('Nombre guardado')
    expect(field()).toHaveValue('Sabor Paceño')
  })

  it('is empty until one is saved, with data from before it existed', async () => {
    backend.restaurant.name = null
    await open()
    await settle()
    expect(field()).toHaveValue('')
  })

  it('is refused at its field when empty', async () => {
    await open()
    await settle()
    type('Nombre del restaurante', '  ')
    await saveName()
    expect(field()).toHaveAccessibleDescription('Escriba el nombre del restaurante.')
    expect(field()).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it('is saved without touching unsaved PIN settings', async () => {
    await open()
    await settle()
    fireEvent.click(requirePin())
    type('Nombre del restaurante', 'Sabor')
    await saveName()
    expect(backend.writes.map((c) => c.path)).toEqual([RESTAURANT])
    expect(requirePin()).toBeChecked()
  })

  it('shows a change from another window, but not over something typed', async () => {
    await open()
    await settle()
    await changedElsewhere('Sabor')
    expect(field()).toHaveValue('Sabor')
    type('Nombre del restaurante', 'Pensión')
    await changedElsewhere('Otro')
    expect(field()).toHaveValue('Pensión')
  })

  it('stays as typed when the save fails', async () => {
    backend.unreachable('PUT', RESTAURANT)
    await open()
    await settle()
    type('Nombre del restaurante', 'Sabor')
    await saveName()
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(field()).toHaveValue('Sabor')
  })

  it('says when it can not be loaded, and tries again', async () => {
    backend.unreachable('GET', RESTAURANT)
    await open()
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el nombre del restaurante.')
    backend.answer('GET', RESTAURANT, () => json(200, backend.restaurant))
    click('Reintentar')
    await settle()
    expect(field()).toHaveValue('Pensión Doña Rosa')
  })
})

describe('Ajustes', () => {
  it('saves only with Guardar', async () => {
    await open()
    expect(requirePin()).not.toBeChecked()
    fireEvent.click(requirePin())
    fireEvent.click(idleLock())
    type('Minutos sin uso', '15')
    expect(backend.writes).toEqual([])

    await save()
    expect(backend.writes).toEqual([
      { method: 'PUT', path: PATH, body: { requirePin: true, idleLockMinutes: 15 } },
    ])
    expect(screen.getAllByRole('status').map((s) => s.textContent).join('')).toContain('Ajustes guardados')
    expect(requirePin()).toBeChecked()
  })

  it('forgets what was not saved when leaving Administrar', async () => {
    await open()
    fireEvent.click(requirePin())
    click('Volver a pedidos')
    await openManage()
    goTo('Ajustes')
    expect(requirePin()).not.toBeChecked()
    expect(backend.writes).toEqual([])
  })

  it('keeps what was not saved while switching sections', async () => {
    await open()
    fireEvent.click(requirePin())
    goTo('Productos')
    goTo('Ajustes')
    expect(requirePin()).toBeChecked()
  })

  it.each(['0', '61', 'abc', '', '1.5', '-3'])('refuses %j minutes', async (minutes) => {
    backend.access = sampleAccess({ requirePin: false, idleLockMinutes: 10 })
    await open()
    fireEvent.click(requirePin())
    type('Minutos sin uso', minutes)
    await save()
    const field = screen.getByLabelText('Minutos sin uso')
    expect(field).toHaveAccessibleDescription('Escriba un número entero de 1 a 60.')
    expect(field).toHaveValue(minutes)
    expect(backend.writes).toEqual([])
  })

  it.each(['1', '60'])('accepts %s minutes', async (minutes) => {
    await open()
    fireEvent.click(requirePin())
    fireEvent.click(idleLock())
    type('Minutos sin uso', minutes)
    await save()
    expect(backend.writes[0]!.body).toEqual({ requirePin: true, idleLockMinutes: Number(minutes) })
  })

  it('has no idle lock while PIN login is off, and keeps the minutes saved', async () => {
    backend.access.idleLockMinutes = 20
    await open()
    expect(idleLock()).toBeDisabled()
    expect(idleLock()).not.toBeChecked()
    expect(screen.queryByLabelText('Minutos sin uso')).not.toBeInTheDocument()
    await save()
    expect(backend.writes[0]!.body).toEqual({ requirePin: false, idleLockMinutes: 20 })
    fireEvent.click(requirePin())
    expect(screen.getByLabelText('Minutos sin uso')).toHaveValue('20')
  })

  it('keeps what was entered when the save fails', async () => {
    await open()
    fireEvent.click(requirePin())
    backend.unreachable('PUT', PATH)
    await save()
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(requirePin()).toBeChecked()
  })
})

describe('new recovery code', () => {
  it('is generated and shown after confirming', async () => {
    await open()
    backend.answer('POST', NEW_CODE, () => json(200, { recoveryCode: 'K7QF-9XHM-2RTW' }))
    click('Generar un código nuevo')
    expect(front()).toHaveTextContent('El código anterior dejará de funcionar.')
    expect(backend.writes).toEqual([])
    fireEvent.click(inFront().getByRole('button', { name: 'Generar un código nuevo' }))
    await settle()
    expect(front()).toHaveTextContent('K7QF-9XHM-2RTW')
    click('Ya lo anoté')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is not generated after cancelling', async () => {
    await open()
    click('Generar un código nuevo')
    click('Cancelar')
    expect(backend.writes).toEqual([])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
