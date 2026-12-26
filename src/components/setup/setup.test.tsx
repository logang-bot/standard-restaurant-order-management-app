import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackupInfo } from '@/lib/backups'
import { es } from '@/strings/es'
import {
  BEFORE_RESTORE, DEC_18, FakeBackend, NOBODY, backupStatus, employee, json, onlyMarcelo, refusal,
  sampleMenu,
} from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  askManage, button, click, front, inFront, nav, reduceMotion, settle, startApp, type,
} from '@/test/renderApp'

const pickFolder = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: pickFolder }))

const FOLDER = '/media/usb/Copias'
const SETTINGS = '/api/backups/settings'
const CODE = 'K7QF-9XHM-2RTW'
const START = '¿Cómo quiere empezar?'
const NAME = '¿Cómo se llama el restaurante?'
const FOLDER_STEP = '¿Dónde se guardan las copias de seguridad?'
const MANAGER = 'Cree al encargado'
const DEC_24: BackupInfo = {
  ...DEC_18,
  name: 'pedidos-2026-12-24_220500.db',
  takenAt: new Date(new Date().getFullYear(), 11, 24, 22, 5).toISOString(),
}
const EMPTY: BackupInfo = { ...BEFORE_RESTORE, sourceEmpty: true }
const UNREADABLE: BackupInfo = {
  ...DEC_18,
  name: 'pedidos-2026-12-25_100000.db',
  takenAt: new Date(new Date().getFullYear(), 11, 25, 10, 0).toISOString(),
  kind: null,
}

let backend: FakeBackend
/** What is in the folder chosen in the setup. */
let inFolder: BackupInfo[]

beforeEach(() => {
  FakeSocket.reset()
  pickFolder.mockReset()
  reduceMotion()
  inFolder = []
  backend = new FakeBackend()
  backend.access = NOBODY
  backend.restaurant = { name: null, hasData: false }
  backend.menu = { ...sampleMenu(), categories: [], items: [] }
  backend.status = backupStatus({
    folder: null, folderReachable: false, warning: 'no_folder', lastSuccessAt: null, backups: [],
  })
  backend.answer('PUT', SETTINGS, (body) => {
    const { folder } = body as { folder: string }
    backend.status = backupStatus({ folder, warning: 'stale', lastSuccessAt: null, backups: inFolder })
    return json(200, backend.status)
  })
  backend.answer('POST', '/api/employees', () => {
    backend.access = onlyMarcelo()
    backend.restaurant.hasData = true
    return json(201, { id: 1, access: backend.access, recoveryCode: CODE })
  })
  backend.answer('POST', '/api/backups', () => {
    backend.status = { ...backend.status, warning: 'none' }
    return json(201, { backup: DEC_24, status: backend.status })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

/** Lets a save that opens Administrar first arrive. */
const saved = async () => {
  for (let i = 0; i < 4; i++) await settle()
}
const step = () => screen.queryByRole('heading', { level: 2 })?.textContent
const press = async (name: string | RegExp) => {
  click(name)
  await saved()
}
const withFolder = (backups: BackupInfo[] = []) => {
  backend.status = backupStatus({ warning: 'stale', lastSuccessAt: null, backups })
}
const alert = () => screen.getByRole('alert')
const header = () => within(screen.getByRole('banner'))
const setPin = (pin: string, repeat = pin) => {
  type(/^PIN/, pin)
  type('Repita el PIN', repeat)
}

describe('which step the setup starts at', () => {
  it.each([
    [false, null, false, START],
    [false, null, true, START],
    [false, 'Sabor', false, FOLDER_STEP],
    [false, 'Sabor', true, MANAGER],
    [true, null, false, NAME],
    [true, null, true, NAME],
    [true, 'Sabor', false, FOLDER_STEP],
    [true, 'Sabor', true, MANAGER],
  ])('data %s, name %s, folder %s: %s', async (hasData, name, folder, expected) => {
    backend.restaurant = { name, hasData }
    if (folder) withFolder()
    await startApp(backend)
    expect(step()).toBe(expected)
  })

  it('is not shown with a manager and no name', async () => {
    backend.access = onlyMarcelo()
    backend.restaurant = { name: null, hasData: true }
    await startApp(backend)
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    expect(backend.calls.some((c) => c.path === '/api/restaurant')).toBe(false)
  })

  it('is shown instead of the question with an active receptionist', async () => {
    backend.access = { ...NOBODY, employees: [employee(2, 'Ana')] }
    backend.restaurant = { name: 'Sabor', hasData: true }
    withFolder()
    await startApp(backend)
    expect(step()).toBe(MANAGER)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays where the person is when something changes in another window', async () => {
    await startApp(backend)
    await press(/^Empezar de cero/)
    type('Nombre del restaurante', 'Sab')
    backend.restaurant = { name: 'Otro', hasData: true }
    await act(async () => FakeSocket.latest().receive({ seq: 1, type: 'restaurant.changed' }))
    await settle()
    expect(step()).toBe(NAME)
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Sab')
  })
})

describe('around the setup', () => {
  it('the header has no Administrar, no backup warning and no restored-data notice', async () => {
    backend.status.restoreNotice = { restoredTakenAt: DEC_18.takenAt, newest: null }
    await startApp(backend)
    expect(screen.queryByRole('button', { name: 'Administrar' })).not.toBeInTheDocument()
    expect(screen.queryByText(es.backups.warning.no_folder)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Datos restaurados' })).not.toBeInTheDocument()
    expect(header().getByRole('heading')).toHaveTextContent('Pedidos')
    expect(header().getByText('v0.1.0')).toBeInTheDocument()
    expect(header().getByRole('button', { name: 'Usar tema oscuro' })).toBeInTheDocument()
  })

  it('a lost connection is shown and keeps what was typed', async () => {
    await startApp(backend)
    await press(/^Empezar de cero/)
    type('Nombre del restaurante', 'Sabor')
    act(() => FakeSocket.latest().drop())
    expect(header().getByRole('status')).toHaveTextContent('Sin conexión, reintentando…')
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Sabor')
  })

  it.each(['/api/restaurant', '/api/backups'])('says that %s can not be loaded and tries again', async (path) => {
    backend.unreachable('GET', path)
    await startApp(backend)
    expect(step()).toBeUndefined()
    expect(alert()).toHaveTextContent('No se pudieron cargar los datos')
    backend.answer('GET', path, () =>
      json(200, path === '/api/backups' ? backend.status : backend.restaurant),
    )
    await press('Reintentar')
    expect(step()).toBe(START)
  })

  it('can not be skipped with Administrar while the employees do not load', async () => {
    backend.unreachable('GET', '/api/access')
    await startApp(backend)
    backend.answer('GET', '/api/access', () => json(200, backend.access))
    await askManage()
    await settle()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(step()).toBe(START)
  })
})

describe('going back', () => {
  it('goes through every step before the current one', async () => {
    backend.restaurant.name = 'Sabor'
    withFolder()
    await startApp(backend)
    for (const expected of [FOLDER_STEP, NAME, START]) {
      await press('Atrás')
      expect(step()).toBe(expected)
    }
    expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument()
    expect(button(/^Restaurar una copia/)).toBeInTheDocument()
    await press(/^Empezar de cero/)
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Sabor')
  })

  it('does not reach the first choice when there is data', async () => {
    backend.restaurant = { name: 'Sabor', hasData: true }
    await startApp(backend)
    await press('Atrás')
    expect(step()).toBe(NAME)
    expect(screen.queryByRole('button', { name: 'Atrás' })).not.toBeInTheDocument()
  })
})

describe('restaurant name', () => {
  beforeEach(async () => {
    await startApp(backend)
    await press(/^Empezar de cero/)
  })
  const field = () => screen.getByLabelText('Nombre del restaurante')

  it('is asked for after Empezar de cero, with the focus on the field', () => {
    expect(step()).toBe(NAME)
    expect(field()).toHaveFocus()
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument()
    expect(backend.writes).toEqual([])
  })

  it.each(['', '   '])('is refused at its field when it is %j', async (name) => {
    type('Nombre del restaurante', name)
    await press('Continuar')
    expect(field()).toHaveAccessibleDescription('Escriba el nombre del restaurante.')
    expect(field()).toHaveFocus()
    expect(backend.writes).toEqual([])
  })

  it('is saved once with manager access, and the folder comes next', async () => {
    type('Nombre del restaurante', ' Pensión Doña Rosa ')
    click('Continuar')
    fireEvent.submit(field().closest('form')!)
    await saved()
    expect(backend.writes).toEqual([
      { method: 'PUT', path: '/api/restaurant', body: { name: 'Pensión Doña Rosa' } },
    ])
    const at = backend.calls.findIndex((c) => c.method === 'PUT')
    expect(backend.headers[at]).toHaveProperty('X-Manage', 'manage-1')
    expect(step()).toBe(FOLDER_STEP)
    expect(screen.getByText('Paso 2 de 3')).toBeInTheDocument()
    expect(screen.getByLabelText('Carpeta')).toHaveFocus()
  })

  it('stays as typed when the save fails', async () => {
    backend.unreachable('PUT', '/api/restaurant')
    type('Nombre del restaurante', 'Sabor')
    await press('Continuar')
    expect(alert()).toHaveTextContent('No hay conexión')
    expect(field()).toHaveValue('Sabor')
    expect(step()).toBe(NAME)
  })
})

describe('restoring', () => {
  const path = (backup: BackupInfo) => `/api/backups/${backup.name}/restore`
  async function search() {
    await startApp(backend)
    await press(/^Restaurar una copia/)
    type('Carpeta', FOLDER)
    await press('Buscar copias')
  }
  const confirm = async () => {
    fireEvent.click(inFront().getByRole('button', { name: 'Restaurar' }))
    await saved()
  }

  it('saves the folder without days and suggests the newest readable copy with data', async () => {
    inFolder = [EMPTY, UNREADABLE, DEC_24, DEC_18]
    await search()
    expect(backend.writes).toEqual([{ method: 'PUT', path: SETTINGS, body: { folder: FOLDER } }])
    expect(screen.getByRole('main')).toHaveTextContent('24 dic, 22:05')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus()
  })

  it('restores it after confirming, without mentioning current data', async () => {
    inFolder = [DEC_24]
    await search()
    await press('Restaurar esta copia')
    expect(front()).toHaveTextContent('24 dic, 22:05')
    expect(front()).toHaveTextContent('hará falta el PIN')
    expect(front()).not.toHaveTextContent('datos actuales')
    backend.answer('POST', path(DEC_24), () => json(202, {}))
    await confirm()
    expect(backend.writes.at(-1)).toMatchObject({ method: 'POST', path: path(DEC_24) })
    expect(screen.getByText('Restaurando…')).toBeInTheDocument()
  })

  it('does nothing when cancelled', async () => {
    inFolder = [DEC_24]
    await search()
    await press('Restaurar esta copia')
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(backend.writes).toHaveLength(1)
    expect(button('Restaurar esta copia')).toBeInTheDocument()
  })

  it('lists the others newest first, without the empty ones, and restores one', async () => {
    inFolder = [EMPTY, UNREADABLE, DEC_24, DEC_18]
    await search()
    await press('Elegir otra copia')
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('No se puede leer')
    expect(within(items[0]!).queryByRole('button')).not.toBeInTheDocument()
    expect(items[1]).toHaveTextContent('24 dic, 22:05')
    expect(items[2]).toHaveTextContent('18 dic, 14:30')
    await press('Restaurar la copia del 18 dic, 14:30')
    backend.answer('POST', path(DEC_18), () => json(202, {}))
    await confirm()
    expect(backend.writes.at(-1)!.path).toBe(path(DEC_18))
  })

  it.each([
    ['nothing', []],
    ['only empty and unreadable copies', [EMPTY, UNREADABLE]],
  ])('says so when the folder has %s, and offers both ways out', async (_, backups) => {
    inFolder = backups
    await search()
    expect(step()).toBe('No hay copias con datos en esa carpeta')
    await press('Elegir otra carpeta')
    expect(screen.getByLabelText('Carpeta')).toHaveValue(FOLDER)
    await press('Buscar copias')
    await press('Empezar de cero')
    expect(step()).toBe(NAME)
  })

  it('shows a folder that can not be used at its field', async () => {
    backend.refuse('PUT', SETTINGS, 400, 'backup_folder_invalid')
    await search()
    expect(screen.getByLabelText('Carpeta')).toHaveAccessibleDescription(es.errors.backup_folder_invalid!)
    expect(screen.getByLabelText('Carpeta')).toHaveValue(FOLDER)
  })

  it('asks for a folder first', async () => {
    await startApp(backend)
    await press(/^Restaurar una copia/)
    await press('Buscar copias')
    expect(alert()).toHaveTextContent('Elija la carpeta con las copias.')
    expect(backend.writes).toEqual([])
  })

  it.each(['backup_invalid', 'backup_too_new'])('shows %s and lets another copy be chosen', async (code) => {
    inFolder = [DEC_24, DEC_18]
    await search()
    await press('Restaurar esta copia')
    backend.refuse('POST', path(DEC_24), 422, code)
    await confirm()
    expect(alert()).toHaveTextContent(es.errors[code]!)
    expect(screen.queryByText('Restaurando…')).not.toBeInTheDocument()
    await press('Elegir otra copia')
    expect(button('Restaurar la copia del 18 dic, 14:30')).toBeInTheDocument()
  })

  it('goes back to the first choice', async () => {
    await search()
    await press('Atrás')
    expect(step()).toBe(START)
  })
})

describe('backup folder', () => {
  beforeEach(() => {
    backend.restaurant.name = 'Sabor'
  })
  async function choose() {
    await startApp(backend)
    type('Carpeta', FOLDER)
    await press('Continuar')
  }

  it('is saved without days, and the manager comes next', async () => {
    await choose()
    expect(backend.writes).toEqual([{ method: 'PUT', path: SETTINGS, body: { folder: FOLDER } }])
    expect(step()).toBe(MANAGER)
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
  })

  it('can be left for later', async () => {
    await startApp(backend)
    await press('Elegir más tarde')
    expect(step()).toBe(MANAGER)
    expect(backend.writes).toEqual([])
  })

  it('is asked for when nothing was chosen', async () => {
    await startApp(backend)
    await press('Continuar')
    expect(alert()).toHaveTextContent('Elija una carpeta')
    expect(step()).toBe(FOLDER_STEP)
  })

  it('stays when it can not be used, and another one can be chosen', async () => {
    backend.answer('PUT', SETTINGS, () => refusal(400, 'backup_folder_invalid'))
    await choose()
    expect(screen.getByLabelText('Carpeta')).toHaveAccessibleDescription(es.errors.backup_folder_invalid!)
    expect(step()).toBe(FOLDER_STEP)
  })

  it('uses the system picker in the desktop app, which can be cancelled', async () => {
    ;(window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
    await startApp(backend)
    expect(screen.getByRole('heading', { level: 2 })).toHaveFocus()
    pickFolder.mockResolvedValueOnce(null)
    await press('Elegir carpeta…')
    expect(screen.getByText('Ninguna carpeta elegida')).toBeInTheDocument()
    pickFolder.mockResolvedValueOnce('D:\\Copias José')
    await press('Elegir carpeta…')
    await press('Continuar')
    expect(backend.writes.map((c) => c.body)).toEqual([{ folder: 'D:\\Copias José' }])
  })

  it('with older data names its newest copy, and can go on without restoring', async () => {
    inFolder = [EMPTY, DEC_24, DEC_18]
    await choose()
    expect(step()).toBe(FOLDER_STEP)
    expect(screen.getByRole('main')).toHaveTextContent('La más reciente es del 24 dic, 22:05.')
    await press('Continuar sin restaurar')
    expect(step()).toBe(MANAGER)
    expect(backend.writes).toHaveLength(1)
  })

  it('with older data offers to restore it, and Atrás comes back here', async () => {
    inFolder = [DEC_24, DEC_18]
    await choose()
    await press('Restaurar esa copia')
    expect(front()).toHaveTextContent('24 dic, 22:05')
    expect(front()).toHaveTextContent('hará falta el PIN')
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    expect(button('Elegir otra copia')).toBeInTheDocument()
    await press('Atrás')
    expect(step()).toBe(FOLDER_STEP)
  })

  it('says it again when the setup is opened later', async () => {
    withFolder([DEC_24])
    await startApp(backend)
    await press('Atrás')
    expect(screen.getByLabelText('Carpeta')).toHaveValue(FOLDER)
    expect(button('Restaurar esa copia')).toBeInTheDocument()
    // Another folder has to be saved before anything is known about it.
    type('Carpeta', '/otra')
    expect(screen.queryByRole('button', { name: 'Restaurar esa copia' })).not.toBeInTheDocument()
  })

  it('does not offer older data when there is data', async () => {
    backend.restaurant.hasData = true
    inFolder = [DEC_24]
    await choose()
    expect(step()).toBe(MANAGER)
  })
})

describe('first manager', () => {
  beforeEach(() => {
    backend.restaurant.name = 'Sabor'
  })
  async function create(folder = true) {
    if (folder && !backend.status.folder) withFolder()
    await startApp(backend)
    if (!folder) await press('Elegir más tarde')
    type('Nombre', ' Marcelo ')
    setPin('1111')
    await press('Crear encargado')
  }
  const backups = () => backend.writes.filter((c) => c.path === '/api/backups')

  it('needs a name, a PIN and the same PIN again, each at its field', async () => {
    withFolder()
    await startApp(backend)
    await press('Crear encargado')
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Escriba el nombre del encargado.')
    type('Nombre', 'Marcelo')
    await press('Crear encargado')
    expect(screen.getByLabelText(/^PIN/)).toHaveAccessibleDescription('El PIN debe tener 4 dígitos.')
    setPin('1111', '1112')
    await press('Crear encargado')
    expect(screen.getByLabelText('Repita el PIN')).toHaveAccessibleDescription('Los PIN no coinciden.')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Marcelo')
    expect(backend.writes).toEqual([])
  })

  it('shows a taken name at the name', async () => {
    backend.refuse('POST', '/api/employees', 409, 'employee_name_taken')
    await create()
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription(es.errors.employee_name_taken!)
    expect(backups()).toEqual([])
  })

  it('is created once, with the code in front of Productos and no PIN asked', async () => {
    withFolder()
    await startApp(backend)
    type('Nombre', ' Marcelo ')
    setPin('1111')
    click('Crear encargado')
    fireEvent.submit(screen.getByLabelText('Nombre').closest('form')!)
    await saved()
    expect(backend.writes.filter((c) => c.path === '/api/employees')).toEqual([
      { method: 'POST', path: '/api/employees', body: { name: 'Marcelo', role: 'manager', pin: '1111' } },
    ])
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(front()).toHaveTextContent(CODE)
    await press('Ya lo anoté')
    expect(within(nav()).getByRole('button', { current: 'page' })).toHaveTextContent('Productos')
    expect(button('Ir a Categorías')).toBeInTheDocument()
    expect(backend.calls.filter((c) => c.path === '/api/manage')).toHaveLength(1)

    await press('Volver a pedidos')
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    await askManage()
    expect(front()).toHaveTextContent('PIN de encargado')
  })

  it('takes a first backup when there is a folder', async () => {
    await create()
    expect(backups()).toHaveLength(1)
    await press('Ya lo anoté')
    expect(screen.queryByText(es.backups.warning.stale)).not.toBeInTheDocument()
  })

  it('takes none without a folder, and the header warns', async () => {
    await create(false)
    expect(backups()).toEqual([])
    await press('Ya lo anoté')
    expect(button(es.backups.warning.no_folder)).toBeInTheDocument()
  })

  it('is not held up by a failed first backup', async () => {
    backend.refuse('POST', '/api/backups', 409, 'backup_folder_unavailable')
    await create()
    await press('Ya lo anoté')
    expect(nav()).toBeInTheDocument()
    expect(button(es.backups.warning.stale)).toBeInTheDocument()
  })

  it('is all that is asked for when only the manager is missing', async () => {
    backend.restaurant.hasData = true
    withFolder()
    await startApp(backend)
    expect(screen.getByRole('main')).toHaveTextContent('No hay ningún encargado activo.')
    expect(screen.queryByText(/^Paso/)).not.toBeInTheDocument()
  })

  it('brings the restored-data notice that waited for the setup', async () => {
    withFolder()
    backend.status.restoreNotice = { restoredTakenAt: DEC_18.takenAt, newest: null }
    await create()
    await press('Ya lo anoté')
    expect(screen.getByRole('region', { name: 'Datos restaurados' })).toBeInTheDocument()
  })
})
