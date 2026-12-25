import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { es } from '@/strings/es'
import {
  BEFORE_RESTORE, DEC_18, FakeBackend, MANAGER_PIN, PIN, backupStatus, employee, json, sampleAccess,
} from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  button, click, front, goTo, inFront, nav, openManage, press, reduceMotion, renderApp, settle, type,
} from '@/test/renderApp'

const QUESTION = '¿Quién está atendiendo?'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
  backend.access = sampleAccess()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
const title = () => (dialogs().length ? within(front()).getAllByRole('heading')[0]!.textContent : undefined)
const manageShown = () => screen.queryByRole('navigation', { name: 'Administrar', hidden: true }) !== null
const names = () =>
  inFront().getAllByRole('listitem').map((li) => li.textContent)
async function choose(name: RegExp) {
  fireEvent.click(inFront().getByRole('button', { name }))
  await settle()
}
/** The app with *Ana* working. */
async function withAna() {
  await renderApp(backend)
  await choose(/^Ana/)
  if (backend.access.requirePin) await press(PIN)
}
async function changeAccess(changes: Partial<typeof backend.access>, seq = 1) {
  backend.access = { ...backend.access, ...changes }
  act(() => FakeSocket.latest().receive({ seq, type: 'access.changed' }))
  await settle()
}
const sent = (path: string) =>
  backend.calls.filter((c) => c.path === path && c.method === 'POST').map((c) => c.body)

describe('who is working', () => {
  it('is asked every time the app opens, and one tap answers', async () => {
    await renderApp(backend)
    expect(title()).toBe(QUESTION)
    expect(names()).toEqual(['AnaRecepción', 'LuisRecepción', 'MarceloEncargado'])
    // The header stays in the page behind it.
    expect(document.querySelector('header')).toHaveTextContent('Pedidos')
    await choose(/^Ana/)
    expect(dialogs()).toHaveLength(0)
    expect(button('Ana')).toBeInTheDocument()
    expect(sent('/api/session')).toEqual([{ employeeId: 2 }])
  })

  it('leaves inactive employees out', async () => {
    backend.access.employees.push(employee(4, 'Bruno', { active: false }))
    await renderApp(backend)
    expect(names()).toHaveLength(3)
  })

  it('is not asked without employees', async () => {
    backend = new FakeBackend()
    await renderApp(backend)
    expect(dialogs()).toHaveLength(0)
  })

  it('can not be closed with Esc or a click outside', async () => {
    await renderApp(backend)
    await press('Escape')
    fireEvent.pointerDown(document.body)
    expect(title()).toBe(QUESTION)
    expect(screen.queryByRole('button', { name: 'Cerrar' })).not.toBeInTheDocument()
  })

  it('says that the names can not be loaded and tries again', async () => {
    backend.unreachable('GET', '/api/access')
    await renderApp(backend)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la lista de empleados.')
    backend.answer('GET', '/api/access', () => json(200, backend.access))
    click('Reintentar')
    await settle()
    expect(names()).toHaveLength(3)
  })

  it('shows why someone could not be chosen', async () => {
    await renderApp(backend)
    backend.unreachable('POST', '/api/session')
    await choose(/^Ana/)
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(title()).toBe(QUESTION)
  })

  it('offers Administrar, and asks again afterwards', async () => {
    await renderApp(backend)
    await openManage()
    expect(title()).toBe('PIN de encargado')
    click('Cancelar')
    expect(title()).toBe(QUESTION)
    await openManage()
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(0)
    expect(nav()).toBeInTheDocument()
    click('Volver a pedidos')
    expect(title()).toBe(QUESTION)
  })
})

describe('current user', () => {
  it('switches from the name in the header', async () => {
    await withAna()
    click('Ana')
    expect(inFront().getByRole('button', { current: true })).toHaveTextContent('Ana')
    await choose(/^Luis/)
    expect(button('Luis')).toBeInTheDocument()
    expect(dialogs()).toHaveLength(0)
  })

  it('does not change when the list is closed', async () => {
    await withAna()
    click('Ana')
    await press('Escape')
    expect(dialogs()).toHaveLength(0)
    expect(sent('/api/session')).toHaveLength(1)
  })

  it('closes Administrar when switching to someone else', async () => {
    await withAna()
    await openManage()
    await press(MANAGER_PIN)
    click('Ana')
    await choose(/^Luis/)
    expect(manageShown()).toBe(false)
    await openManage()
    expect(title()).toBe('PIN de encargado')
  })

  it('shows a new name live', async () => {
    await withAna()
    await changeAccess({ employees: [employee(2, 'Ana Rojas'), ...backend.access.employees.slice(1)] })
    expect(button('Ana Rojas')).toBeInTheDocument()
  })

  it('stops being it when deactivated, and the app asks once Administrar is closed', async () => {
    await withAna()
    await openManage()
    await press(MANAGER_PIN)
    const [ana, ...others] = backend.access.employees
    await changeAccess({ employees: [...others, { ...ana!, active: false }] })
    expect(dialogs()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Ana' })).not.toBeInTheDocument()
    click('Volver a pedidos')
    expect(title()).toBe(QUESTION)
    expect(names()).toEqual(['LuisRecepción', 'MarceloEncargado'])
  })
})

describe('PIN login', () => {
  beforeEach(() => {
    backend.access.requirePin = true
  })

  it('asks for the PIN of the person chosen', async () => {
    await renderApp(backend)
    await choose(/^Ana/)
    expect(title()).toBe('PIN de Ana')
    await press('9999')
    expect(inFront().getAllByRole('status')[0]).toHaveTextContent('PIN incorrecto')
    await press(PIN)
    expect(dialogs()).toHaveLength(0)
    expect(button('Ana')).toBeInTheDocument()
    expect(sent('/api/session')).toEqual([
      { employeeId: 2, pin: '9999' },
      { employeeId: 2, pin: PIN },
    ])
  })

  it('keeps the current user when the switch is cancelled', async () => {
    await withAna()
    click('Ana')
    await choose(/^Marcelo/)
    expect(title()).toBe('PIN de Marcelo')
    click('Cancelar')
    expect(button('Ana')).toBeInTheDocument()
    expect(dialogs()).toHaveLength(0)
  })

  it('makes someone without a PIN create one, twice', async () => {
    await renderApp(backend)
    await choose(/^Luis/)
    expect(title()).toBe('Cree su PIN')
    await press('5555')
    expect(title()).toBe('Repita su PIN')
    await press('5556')
    expect(title()).toBe('Cree su PIN')
    expect(inFront().getAllByRole('status')[0]).toHaveTextContent('Los PIN no coinciden')
    expect(sent('/api/session')).toEqual([])

    await press('5555')
    await press('5555')
    expect(sent('/api/session')).toEqual([{ employeeId: 3, newPin: '5555' }])
    expect(button('Luis')).toBeInTheDocument()
    expect(dialogs()).toHaveLength(0)
  })

  it('asks for the PIN when it was turned on in another window', async () => {
    backend.access.requirePin = false
    await renderApp(backend)
    backend.access = { ...backend.access, requirePin: true }
    await choose(/^Ana/)
    expect(title()).toBe('PIN de Ana')
  })
})

describe('opening Administrar', () => {
  it('asks for a manager PIN every time, also from a manager', async () => {
    await renderApp(backend)
    await choose(/^Marcelo/)
    for (let i = 0; i < 2; i++) {
      await openManage()
      expect(title()).toBe('PIN de encargado')
      await press(PIN)
      expect(inFront().getAllByRole('status')[0]).toHaveTextContent('PIN incorrecto')
      expect(manageShown()).toBe(false)
      await press(MANAGER_PIN)
      expect(nav()).toBeInTheDocument()
      expect(button('Marcelo')).toBeInTheDocument()
      click('Volver a pedidos')
    }
    expect(backend.calls.filter((c) => c.method === 'DELETE' && c.path === '/api/manage')).toHaveLength(2)
  })

  it.each(['Cancelar', 'Escape'])('stays where it was with %s', async (how) => {
    await withAna()
    await openManage()
    if (how === 'Escape') await press(how)
    else click(how)
    expect(dialogs()).toHaveLength(0)
    expect(manageShown()).toBe(false)
  })

  it('does not ask again while it is open', async () => {
    await withAna()
    await openManage()
    await press(MANAGER_PIN)
    goTo('Categorías')
    await openManage()
    expect(dialogs()).toHaveLength(0)
    expect(within(nav()).getByRole('button', { current: 'page' })).toHaveTextContent('Categorías')
  })

  it('reaches Copias de seguridad from the backup warning, which a receptionist sees', async () => {
    backend.status = backupStatus({ warning: 'stale' })
    await withAna()
    click(es.backups.warning.stale)
    await settle()
    expect(title()).toBe('PIN de encargado')
    await press(MANAGER_PIN)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Copias de seguridad')
  })

  it('reaches the confirmation of the newest backup after the PIN', async () => {
    backend.status = backupStatus({
      restoreNotice: {
        restoredTakenAt: DEC_18.takenAt,
        newest: { ...BEFORE_RESTORE, kind: 'before_restore' },
      },
    })
    await renderApp(backend)
    await choose(/^Marcelo/)
    click('Restaurar la copia más reciente')
    await settle()
    await press(MANAGER_PIN)
    expect(front()).toHaveTextContent('25 dic, 18:30')
  })

  it('opens without a PIN while there is no manager, with a notice in every section', async () => {
    backend = new FakeBackend()
    await renderApp(backend)
    await openManage()
    expect(dialogs()).toHaveLength(0)
    for (const section of ['Productos', 'Categorías', 'Empleados', 'Copias de seguridad', 'Ajustes']) {
      goTo(section)
      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(section)
      expect(screen.getByText('Administrar no está protegido.')).toBeInTheDocument()
    }
  })

  it('shows why it could not open', async () => {
    backend = new FakeBackend()
    await renderApp(backend)
    backend.unreachable('POST', '/api/manage')
    await openManage()
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
  })
})

describe('restored-data notice', () => {
  const notice = () => screen.queryByRole('region', { name: 'Datos restaurados', hidden: true })
  beforeEach(() => {
    backend.status = backupStatus({
      restoreNotice: { restoredTakenAt: DEC_18.takenAt, newest: null },
    })
  })

  it('is only for managers', async () => {
    await renderApp(backend)
    expect(notice()).not.toBeInTheDocument()
    await choose(/^Ana/)
    expect(notice()).not.toBeInTheDocument()
    await openManage()
    expect(notice()).not.toBeInTheDocument()
    await press(MANAGER_PIN)
    expect(notice()).toBeInTheDocument()
    click('Volver a pedidos')
    expect(notice()).not.toBeInTheDocument()
    click('Ana')
    await choose(/^Marcelo/)
    expect(notice()).toBeInTheDocument()
  })

  it('is for everyone while there is no manager', async () => {
    backend.access = sampleAccess({ employees: [employee(2, 'Ana')], hasManager: false })
    await withAna()
    expect(notice()).toBeInTheDocument()
  })
})

describe('locking', () => {
  const MINUTE = 60_000
  const pass = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * MINUTE))

  beforeEach(() => {
    // The rest stays real, so answers arrive.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  })

  /** Administrar with *Silpancho* open and a new price typed. */
  async function editing() {
    await withAna()
    await openManage()
    await press(MANAGER_PIN)
    click('Editar Silpancho')
    type(/^Precio/, '42')
  }
  const price = () => screen.getByLabelText(/^Precio/)

  it('covers Administrar after 5 minutes and keeps the open form', async () => {
    await editing()
    pass(4)
    fireEvent.keyDown(price(), { key: '2' })
    pass(4)
    expect(title()).toBe('Editar producto')
    pass(1)
    expect(title()).toBe('PIN de encargado')
    expect(front()).toHaveTextContent('Todo sigue como lo dejó.')
    await press('Escape')
    expect(title()).toBe('PIN de encargado')

    await press(MANAGER_PIN)
    expect(title()).toBe('Editar producto')
    expect(price()).toHaveValue('42')
    backend.acceptMenu('PATCH', '/api/menu/items/11', 11, (menu) => menu)
    click('Guardar cambios')
    await settle()
    expect(backend.writes).toEqual([
      { method: 'PATCH', path: '/api/menu/items/11', body: { priceCentavos: 4200 } },
    ])
    expect(backend.headers.at(-1)).toHaveProperty('X-Manage', 'manage-3')
  })

  it('covers Administrar with the pad also when nobody is signed in', async () => {
    await renderApp(backend)
    await openManage()
    await press(MANAGER_PIN)
    click('Editar Silpancho')
    type(/^Precio/, '42')
    pass(5)
    expect(title()).toBe('PIN de encargado')
    await press(MANAGER_PIN)
    expect(price()).toHaveValue('42')
    pass(5)
    click('Cancelar')
    expect(manageShown()).toBe(false)
    expect(title()).toBe(QUESTION)
  })

  it('goes to the orders with Cancelar', async () => {
    await editing()
    pass(5)
    click('Cancelar')
    expect(dialogs()).toHaveLength(0)
    expect(manageShown()).toBe(false)
    expect(button('Ana')).toBeInTheDocument()
  })

  it('locks before the first click after sleeping counts', async () => {
    await editing()
    vi.setSystemTime(Date.now() + 5 * MINUTE)
    act(() => void fireEvent.pointerDown(button('Guardar cambios')))
    expect(title()).toBe('PIN de encargado')
  })

  it('locks also when the backend can not be reached', async () => {
    await editing()
    backend.unreachable('DELETE', '/api/manage')
    pass(5)
    await settle()
    expect(title()).toBe('PIN de encargado')
  })

  it('does not lock while there is no manager', async () => {
    backend = new FakeBackend()
    await renderApp(backend)
    await openManage()
    pass(60)
    expect(dialogs()).toHaveLength(0)
    expect(nav()).toBeInTheDocument()
  })

  it('asks for the PIN when a save is refused with manage_locked, and keeps the form', async () => {
    await editing()
    backend.refuse('PATCH', '/api/menu/items/11', 403, 'manage_locked')
    click('Guardar cambios')
    await settle()
    expect(title()).toBe('PIN de encargado')
    await press(MANAGER_PIN)
    expect(title()).toBe('Editar producto')
    expect(price()).toHaveValue('42')
  })

  describe('of the whole app', () => {
    beforeEach(() => {
      backend.access = sampleAccess({ requirePin: true, idleLockMinutes: 10 })
    })

    it('leaves nobody as the current user, and asks for the PIN again', async () => {
      await withAna()
      pass(9)
      expect(dialogs()).toHaveLength(0)
      pass(1)
      expect(title()).toBe(QUESTION)
      expect(document.querySelector('header')).not.toHaveTextContent('Ana')
      expect(backend.calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/session' })
      await choose(/^Ana/)
      expect(title()).toBe('PIN de Ana')
      await press(PIN)
      expect(dialogs()).toHaveLength(0)
      // And again.
      pass(10)
      expect(title()).toBe(QUESTION)
    })

    it('lets the same person find Administrar as it was, after the manager PIN', async () => {
      await editing()
      pass(10)
      expect(title()).toBe(QUESTION)
      await choose(/^Ana/)
      await press(PIN)
      expect(title()).toBe('PIN de encargado')
      await press(MANAGER_PIN)
      expect(price()).toHaveValue('42')
    })

    it('lets a manager find it as it was from the question', async () => {
      await editing()
      pass(10)
      fireEvent.click(inFront().getByRole('button', { name: 'Administrar' }))
      await settle()
      await press(MANAGER_PIN)
      expect(price()).toHaveValue('42')
    })

    it('gives anyone else the orders', async () => {
      await editing()
      pass(10)
      await choose(/^Marcelo/)
      await press(MANAGER_PIN)
      expect(dialogs()).toHaveLength(0)
      expect(manageShown()).toBe(false)
      expect(button('Marcelo')).toBeInTheDocument()
    })

    it('puts a pad left open away', async () => {
      await withAna()
      await openManage()
      pass(10)
      expect(title()).toBe(QUESTION)
      expect(dialogs()).toHaveLength(1)
      await choose(/^Ana/)
      await press(PIN)
      expect(dialogs()).toHaveLength(0)
    })

    it('does not bring that pad back when PIN login was turned off meanwhile', async () => {
      await withAna()
      await openManage()
      pass(10)
      await changeAccess({ requirePin: false })
      await choose(/^Ana/)
      expect(button('Ana')).toBeInTheDocument()
      expect(dialogs()).toHaveLength(0)
    })

    it('does nothing with PIN login off', async () => {
      backend.access.requirePin = false
      await withAna()
      pass(60)
      expect(dialogs()).toHaveLength(0)
      expect(button('Ana')).toBeInTheDocument()
    })
  })
})

describe('recovery code', () => {
  const CODE = 'K7QF-9XHM-2RTW'
  const RECOVER = '/api/manage/recover'

  async function forgot() {
    await withAna()
    await openManage()
    click('Olvidé mi PIN')
    expect(title()).toBe('Recuperar el acceso')
  }
  function fill(code: string, pin: string, repeat = pin) {
    type('Código de recuperación', code)
    type(/^PIN nuevo/, pin)
    type('Repita el PIN', repeat)
    click('Cambiar PIN y entrar')
  }

  it('gives the only manager a new PIN, opens Administrar and shows a new code', async () => {
    await forgot()
    expect(screen.getByLabelText('Marcelo')).toBeChecked()
    backend.answer('POST', RECOVER, () => json(200, { token: 'recovered', recoveryCode: CODE }))
    fill('aaaabbbbcccc', '7777')
    await settle()
    expect(sent(RECOVER)).toEqual([{ code: 'aaaabbbbcccc', employeeId: 1, newPin: '7777' }])
    expect(dialogs()).toHaveLength(1)
    expect(front()).toHaveTextContent(CODE)
    await press('Escape')
    fireEvent.pointerDown(document.body)
    expect(front()).toHaveTextContent(CODE)
    click('Ya lo anoté')
    expect(dialogs()).toHaveLength(0)
    expect(nav()).toBeInTheDocument()
  })

  it('keeps everything typed when the code is wrong', async () => {
    await forgot()
    backend.refuse('POST', RECOVER, 403, 'recovery_code_wrong')
    fill('AAAA', '7777')
    await settle()
    const code = screen.getByLabelText('Código de recuperación')
    expect(code).toHaveAccessibleDescription('El código no es correcto.')
    expect(code).toHaveFocus()
    expect(code).toHaveValue('AAAA')
    expect(screen.getByLabelText(/^PIN nuevo/)).toHaveValue('7777')
    expect(manageShown()).toBe(false)
  })

  it('asks for what is missing before sending anything', async () => {
    backend.access.employees.push(employee(5, 'Rosa', { role: 'manager', hasPin: true }))
    await forgot()
    expect(screen.queryByLabelText('Ana')).not.toBeInTheDocument()
    fill('', '7777')
    expect(screen.getByRole('alert')).toHaveTextContent('Escriba el código de recuperación.')
    fill(CODE, '7777')
    expect(screen.getByRole('alert')).toHaveTextContent('Elija al encargado')
    fireEvent.click(screen.getByLabelText('Rosa'))
    fill(CODE, '777')
    expect(screen.getByRole('alert')).toHaveTextContent('El PIN debe tener 4 dígitos.')
    fill(CODE, '7777', '7778')
    expect(screen.getByRole('alert')).toHaveTextContent('Los PIN no coinciden.')
    expect(backend.writes).toEqual([])
    click('Cancelar')
    expect(title()).toBe('PIN de encargado')
  })
})
