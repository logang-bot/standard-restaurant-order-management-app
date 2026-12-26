import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { es } from '@/strings/es'
import {
  BEFORE_RESTORE, DEC_18, FakeBackend, MANAGER_PIN, PIN, backupStatus, json, sampleAccess,
} from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  askManage, button, click, front, goTo, inFront, press, reduceMotion, row, settle, startApp, type,
} from '@/test/renderApp'

const MINUTE = 60_000
let backend: FakeBackend
let seq: number

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  seq = 0
  backend = new FakeBackend()
  backend.access = sampleAccess({ pinFree: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
const title = () =>
  dialogs().length ? inFront().getAllByRole('heading')[0]!.textContent : undefined
const manageShown = () => screen.queryByRole('navigation', { name: 'Administrar', hidden: true }) !== null
const screenTitle = () => screen.getByRole('heading', { level: 2 }).textContent
async function choose(name: RegExp) {
  fireEvent.click(inFront().getByRole('button', { name }))
  await settle()
}
/** The app with *Ana*, a receptionist with a PIN, working. */
async function withAna() {
  await startApp(backend)
  await choose(/^Ana/)
}
/** What another window changed. */
async function changedElsewhere(changes: Partial<typeof backend.access>) {
  backend.access = { ...backend.access, ...changes }
  act(() => FakeSocket.latest().receive({ seq: ++seq, type: 'access.changed' }))
  await settle()
}

describe('opening Administrar in the PIN-free mode', () => {
  it('needs no PIN from the header, and neither does choosing a name', async () => {
    await withAna()
    expect(dialogs()).toHaveLength(0)
    expect(button('Ana')).toBeInTheDocument()
    await askManage()
    expect(dialogs()).toHaveLength(0)
    expect(screenTitle()).toBe('Productos')
  })

  it('needs no PIN from the question', async () => {
    await startApp(backend)
    await askManage()
    expect(dialogs()).toHaveLength(0)
    expect(manageShown()).toBe(true)
  })

  it('needs no PIN before the employees have loaded', async () => {
    backend.unreachable('GET', '/api/access')
    await startApp(backend)
    backend.answer('GET', '/api/access', () => json(200, backend.access))
    await askManage()
    expect(dialogs()).toHaveLength(0)
    expect(screenTitle()).toBe('Productos')
  })

  it('needs no PIN from the backup warning, and neither does a backup', async () => {
    backend.status = backupStatus({ warning: 'stale' })
    await withAna()
    click(es.backups.warning.stale)
    await settle()
    expect(screenTitle()).toBe('Copias de seguridad')
    backend.answer('POST', '/api/backups', () => {
      backend.status = backupStatus()
      return json(201, { backup: DEC_18, status: backend.status })
    })
    click('Hacer copia ahora')
    await settle()
    expect(screen.queryByRole('button', { name: es.backups.warning.stale })).not.toBeInTheDocument()
    expect(dialogs()).toHaveLength(0)
  })

  it.each([
    [es.backups.notice.seeBackups, 0],
    [es.backups.notice.restoreNewest, 1],
  ])('needs no PIN from the restored-data notice: %s', async (name, open) => {
    backend.status = backupStatus({
      restoreNotice: {
        restoredTakenAt: DEC_18.takenAt,
        newest: { ...BEFORE_RESTORE, kind: 'before_restore' },
      },
    })
    await startApp(backend)
    await choose(/^Marcelo/)
    click(name)
    await settle()
    expect(dialogs()).toHaveLength(open)
    if (open) expect(front()).toHaveTextContent('25 dic, 18:30')
    else expect(screenTitle()).toBe('Copias de seguridad')
  })

  it('follows the mode when another window turns it on', async () => {
    backend.access = sampleAccess()
    await withAna()
    await askManage()
    expect(title()).toBe('PIN de encargado')
    click('Cancelar')
    await changedElsewhere({ pinFree: true })
    await askManage()
    expect(manageShown()).toBe(true)
    expect(dialogs()).toHaveLength(0)
  })

  it('asks for the PIN when another window has just turned it off', async () => {
    await withAna()
    backend.access = { ...backend.access, pinFree: false }
    await askManage()
    expect(title()).toBe('PIN de encargado')
    expect(manageShown()).toBe(false)
    await press(MANAGER_PIN)
    expect(manageShown()).toBe(true)
  })

  it('says why it could not open', async () => {
    await withAna()
    backend.unreachable('POST', '/api/manage')
    await askManage()
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(manageShown()).toBe(false)
  })
})

describe('leaving Administrar open', () => {
  const pass = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * MINUTE))
  const price = () => screen.getByLabelText(/^Precio/)
  beforeEach(() => {
    // The rest stays real, so answers arrive.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    backend.access.hideAfterMinutes = 60
  })

  /** Administrar with *Silpancho* open and a new price typed. */
  async function editing() {
    await withAna()
    await askManage()
    if (title()) await press(MANAGER_PIN)
    click('Editar Silpancho')
    type(/^Precio/, '42')
  }

  it('does not lock it, and keeps the form', async () => {
    await editing()
    pass(30)
    expect(title()).toBe('Editar producto')
    expect(price()).toHaveValue('42')
  })

  it('locks it after 5 minutes once another window turns the mode off', async () => {
    await editing()
    await changedElsewhere({ pinFree: false })
    expect(title()).toBe('Editar producto')
    pass(5)
    expect(title()).toBe('PIN de encargado')
    expect(price()).toHaveValue('42')
  })

  it('shows the pad when a save is refused because the mode is off', async () => {
    await editing()
    // Also when this window hasn't heard about it yet.
    backend.access = { ...backend.access, pinFree: false }
    backend.refuse('PATCH', '/api/menu/items/11', 403, 'manage_locked')
    click('Guardar cambios')
    await settle()
    expect(title()).toBe('PIN de encargado')
    await press(MANAGER_PIN)
    expect(price()).toHaveValue('42')
  })

  it('gives up the pad of an action when Administrar locks', async () => {
    backend.access.pinFree = false
    await withAna()
    await askManage()
    await press(MANAGER_PIN)
    goTo('Ajustes')
    click('Usar sin PIN')
    fireEvent.click(inFront().getByRole('button', { name: 'Usar sin PIN' }))
    await settle()
    expect(front()).toHaveTextContent('Esta acción necesita el PIN de un encargado.')
    pass(5)
    await settle()
    expect(front()).toHaveTextContent('Administrar se bloqueó por falta de uso.')
    await press(MANAGER_PIN)
    // Back at the dialog, which can be used again.
    expect(title()).toBe('¿Usar la aplicación sin PIN?')
    expect(dialogs()).toHaveLength(1)
    expect(inFront().getByRole('button', { name: 'Usar sin PIN' })).toBeEnabled()
  })

  it('opens a locked one again when another window turns the mode on', async () => {
    backend.access.pinFree = false
    await editing()
    pass(5)
    expect(title()).toBe('PIN de encargado')
    await changedElsewhere({ pinFree: true })
    expect(title()).toBe('Editar producto')
    expect(price()).toHaveValue('42')
  })
})

describe('an action that needs a manager PIN', () => {
  const ANA = '/api/employees/2'
  const toast = () => screen.getAllByRole('status', { hidden: true }).map((s) => s.textContent).join('')
  const saves = () => backend.calls.filter((c) => c.method === 'PATCH')
  const newPin = () => screen.getByLabelText(/^PIN nuevo/)
  const accepted = () => json(200, { id: 2, access: backend.access })

  /** The form of *Ana*, with Administrar open. */
  async function editAna() {
    if (!manageShown()) {
      await withAna()
      await askManage()
      goTo('Empleados')
    }
    fireEvent.click(row('Ana').getByRole('button', { name: /^Editar/ }))
  }
  async function saveNewPin(pin = '5555') {
    await editAna()
    type(/^PIN nuevo/, pin)
    type('Repita el PIN', pin)
    click('Guardar cambios')
    await settle()
  }
  beforeEach(() => backend.protect('PATCH', ANA, accepted))

  it('shows no pad for a change that needs none', async () => {
    backend.answer('PATCH', ANA, accepted)
    await editAna()
    type('Nombre', 'Ana Rojas')
    click('Guardar cambios')
    await settle()
    expect(dialogs()).toHaveLength(0)
    expect(saves()).toHaveLength(1)
  })

  it('is done after the PIN, without another click', async () => {
    await saveNewPin()
    expect(dialogs()).toHaveLength(2)
    expect(title()).toBe('PIN de encargado')
    expect(front()).toHaveTextContent('Esta acción necesita el PIN de un encargado.')
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(0)
    expect(toast()).toContain('Cambios de Ana guardados')
    // The one that was refused, and the same one with the PIN.
    expect(saves().map((c) => c.body)).toEqual([{ pin: '5555' }, { pin: '5555' }])
    expect(backend.headers.at(-1)).toHaveProperty('X-Manager-Pin', MANAGER_PIN)
  })

  it('asks again for the next one', async () => {
    await saveNewPin()
    await press(MANAGER_PIN)
    await saveNewPin('6666')
    expect(title()).toBe('PIN de encargado')
    expect(backend.headers.at(-1)).not.toHaveProperty('X-Manager-Pin')
  })

  it('says when the PIN is wrong, and when there were too many tries', async () => {
    await saveNewPin()
    await press(PIN)
    expect(inFront().getAllByRole('status')[0]).toHaveTextContent('PIN incorrecto')
    backend.refuse('PATCH', ANA, 429, 'pin_locked')
    await press(PIN)
    expect(inFront().getAllByRole('status')[0]).toHaveTextContent('Espere 30 segundos')
    backend.protect('PATCH', ANA, accepted)
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(0)
  })

  it('shows what else is wrong with the form instead of the pad', async () => {
    backend.refuse('PATCH', ANA, 409, 'employee_name_taken')
    await saveNewPin()
    expect(dialogs()).toHaveLength(1)
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription(/nombre/)
  })

  it('shows at the form what fails after the PIN', async () => {
    backend.protect('PATCH', ANA, () => json(409, { error: { code: 'last_manager' } }))
    await saveNewPin()
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(1)
    expect(inFront().getByRole('alert')).toHaveTextContent('encargado')
    expect(newPin()).toHaveValue('5555')
  })

  it.each(['Cancelar', 'Escape'])('leaves the form as it was with %s', async (how) => {
    await saveNewPin()
    if (how === 'Escape') await press(how)
    else {
      fireEvent.click(inFront().getByRole('button', { name: how }))
      await settle()
    }
    expect(title()).toBe('Editar empleado')
    expect(within(front()).queryByRole('alert')).not.toBeInTheDocument()
    expect(newPin()).toHaveValue('5555')
    expect(saves()).toHaveLength(1)
    // Usable again, also from the keyboard.
    expect(button('Guardar cambios')).toBeEnabled()
    expect(button('Guardar cambios')).toHaveFocus()
    click('Guardar cambios')
    await settle()
    expect(title()).toBe('PIN de encargado')
  })

  it('is done with the new PIN after Olvidé mi PIN', async () => {
    await saveNewPin()
    click('Olvidé mi PIN')
    expect(title()).toBe('Recuperar el acceso')
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    expect(title()).toBe('PIN de encargado')

    click('Olvidé mi PIN')
    backend.answer('POST', '/api/manage/recover', () => {
      backend.managerPin = '7777'
      return json(200, { token: 'recovered', recoveryCode: 'K7QF-9XHM-2RTW' })
    })
    type('Código de recuperación', 'AAAA-BBBB-CCCC')
    fireEvent.change(inFront().getByLabelText(/^PIN nuevo/), { target: { value: '7777' } })
    fireEvent.change(inFront().getByLabelText('Repita el PIN'), { target: { value: '7777' } })
    click('Cambiar PIN')
    await settle()
    // The pad waits: the code is shown only once.
    expect(front()).toHaveTextContent('K7QF-9XHM-2RTW')
    expect(dialogs()).toHaveLength(2)
    await press('7777')
    expect(saves()).toHaveLength(1)

    click('Ya lo anoté')
    expect(title()).toBe('PIN de encargado')
    expect(front()).toHaveTextContent('PIN cambiado. Ingrese el PIN nuevo para terminar.')
    await press('7777')
    expect(dialogs()).toHaveLength(0)
    expect(saves()).toHaveLength(2)
    expect(toast()).toContain('Cambios de Ana guardados')
  })
})
