import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessData } from '@/lib/access'
import type { QueueOrder } from '@/lib/orders'
import { FakeBackend, MANAGER_PIN, json, sampleAccess } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  click, front, goTo, inFront, openManage, press, reduceMotion, renderApp, settle, startApp, type,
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
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los datos del restaurante.')
    backend.accept('GET', RESTAURANT)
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

describe('new recovery code in the PIN-free mode', () => {
  const CODE = 'K7QF-9XHM-2RTW'
  beforeEach(() => {
    backend.access.pinFree = true
    backend.protect('POST', NEW_CODE, () => json(200, { recoveryCode: CODE }))
  })
  async function confirm() {
    await open()
    click('Generar un código nuevo')
    fireEvent.click(inFront().getByRole('button', { name: 'Generar un código nuevo' }))
    await settle()
    expect(front()).toHaveTextContent('Esta acción necesita el PIN de un encargado.')
  }

  it('is shown only after the PIN, and nothing covers it', async () => {
    await confirm()
    expect(document.body).not.toHaveTextContent(CODE)
    await press(MANAGER_PIN)
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1)
    expect(front()).toHaveTextContent(CODE)
  })

  it('is not generated after cancelling the pad', async () => {
    await confirm()
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(front()).toHaveTextContent('¿Generar un código nuevo?')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(inFront().getByRole('button', { name: 'Generar un código nuevo' })).toBeEnabled()
    expect(backend.writes).toHaveLength(1)
  })
})

describe('Modo sin PIN', () => {
  const PIN_FREE = '/api/access/pin-free'
  const TURN_ON = 'Usar sin PIN'
  const TURN_OFF = 'Volver a pedir PIN'
  const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
  const said = () => screen.getAllByRole('status', { hidden: true }).map((s) => s.textContent).join('')
  const sent = () => backend.calls.filter((c) => c.path === PIN_FREE).map((c) => c.body)
  const inDialog = async (name: string) => {
    fireEvent.click(inFront().getByRole('button', { name }))
    await settle()
  }
  const padShown = () => dialogs().length > 0 && front().textContent.includes('Esta acción necesita el PIN')
  const administrarOpen = () => screen.queryByRole('heading', { level: 2, name: 'Ajustes' }) !== null

  async function turnOn() {
    click(TURN_ON)
    await inDialog(TURN_ON)
    await press(MANAGER_PIN)
  }

  it('is off, and explains what changes before turning it on', async () => {
    await open()
    expect(screen.queryByLabelText('Minutos para ocultar la pantalla')).not.toBeInTheDocument()
    click(TURN_ON)
    const dialog = front()
    expect(dialog).toHaveTextContent('¿Usar la aplicación sin PIN?')
    const listed = (name: string) =>
      within(inFront().getByRole('list', { name })).getAllByRole('listitem').map((li) => li.textContent)
    expect(listed('Cualquier persona frente a esta laptop podrá:')).toEqual([
      'Cambiar el menú, los precios, las mesas y el nombre del restaurante',
      'Agregar, desactivar o reactivar empleados de recepción, y cambiar nombres',
    ])
    expect(listed('Seguirán necesitando el PIN de un encargado:')).toEqual([
      'Ver las ventas',
      'Poner, cambiar o quitar un PIN',
      'Agregar o quitar encargados',
      'Generar un código de recuperación nuevo',
      'Restaurar una copia de seguridad',
      'Cambiar la carpeta o los días de las copias',
      'Desactivar este modo',
    ])
    expect(dialog).toHaveTextContent(
      'Después de 5 minutos sin uso, la pantalla se ocultará, pero cualquier tecla la mostrará de nuevo.',
    )
    expect(dialog).toHaveTextContent('Esto no protege la aplicación.')
    expect(dialog).not.toHaveTextContent('Pedir PIN para usar la aplicación')
    await inDialog('Cancelar')
    expect(dialogs()).toHaveLength(0)
    expect(backend.writes).toEqual([])
  })

  it('says after how many minutes the screen will hide, also with one', async () => {
    backend.access.hideAfterMinutes = 1
    await open()
    click(TURN_ON)
    expect(front()).toHaveTextContent('Después de 1 minuto sin uso, la pantalla se ocultará')
  })

  it('is marked as on only while it is', async () => {
    await open()
    expect(screen.queryByText('Activado')).not.toBeInTheDocument()
    expect(screen.getByText(/^Con este modo, Administrar se abre sin PIN\./)).toBeInTheDocument()
    await turnOn()
    expect(screen.getByText('Activado')).toBeInTheDocument()
    expect(screen.getByText(/Solo ver las ventas y algunos cambios, .* piden el de un encargado\./)).toBeInTheDocument()
  })

  it('has its own button before the minutes, which are a separate setting', async () => {
    backend.access.pinFree = true
    await open()
    const turnOff = screen.getByRole('button', { name: TURN_OFF })
    const minutes = screen.getByRole('form', { name: 'Modo sin PIN' })
    expect(turnOff.compareDocumentPosition(minutes)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('is turned on with a PIN, also inside Administrar, which stays open', async () => {
    await open()
    click(TURN_ON)
    await inDialog(TURN_ON)
    expect(padShown()).toBe(true)
    expect(backend.access.pinFree).toBe(false)
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(0)
    expect(backend.access.pinFree).toBe(true)
    expect(said()).toContain('Modo sin PIN activado')
    expect(administrarOpen()).toBe(true)
    expect(screen.getByText(/^La aplicación se usa sin PIN\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: TURN_ON })).not.toBeInTheDocument()
  })

  it('says that PIN login goes off with it, only if it is on', async () => {
    backend.access.requirePin = true
    reduceMotion()
    await startApp(backend)
    await openManage()
    goTo('Ajustes')
    click(TURN_ON)
    expect(front()).toHaveTextContent('También se apagará «Pedir PIN para usar la aplicación».')
    await inDialog(TURN_ON)
    await press(MANAGER_PIN)
    expect(requirePin()).not.toBeChecked()
  })

  it('stays off when the pad is cancelled', async () => {
    await open()
    click(TURN_ON)
    await inDialog(TURN_ON)
    await inDialog('Cancelar')
    expect(front()).toHaveTextContent('¿Usar la aplicación sin PIN?')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await inDialog('Cancelar')
    expect(dialogs()).toHaveLength(0)
    expect(backend.access.pinFree).toBe(false)
  })

  it('shows in the dialog why it could not be saved', async () => {
    await open()
    backend.unreachable('PUT', PIN_FREE)
    click(TURN_ON)
    await inDialog(TURN_ON)
    expect(inFront().getByRole('alert')).toHaveTextContent('No hay conexión')
  })

  it('is turned off with a PIN, and Administrar stays open with the new access', async () => {
    backend.access.pinFree = true
    await open()
    click(TURN_OFF)
    expect(front()).toHaveTextContent('¿Volver a pedir PIN?')
    expect(front()).toHaveTextContent('Administrar pedirá el PIN de un encargado cada vez que se abra')
    expect(front()).toHaveTextContent('se bloqueará después de 5 minutos sin uso')
    expect(front()).toHaveTextContent(
      'Para elegir quién está atendiendo seguirá sin hacer falta un PIN. Si también lo quiere ahí, active después «Pedir PIN para usar la aplicación».',
    )
    await inDialog(TURN_OFF)
    await press(MANAGER_PIN)
    expect(dialogs()).toHaveLength(0)
    expect(said()).toContain('Modo sin PIN desactivado')
    expect(administrarOpen()).toBe(true)
    expect(screen.getByRole('button', { name: TURN_ON })).toBeInTheDocument()

    backend.answer('PUT', '/api/restaurant', () => json(200, backend.restaurant))
    type('Nombre del restaurante', 'Sabor')
    await saveIn('Restaurante')
    expect(backend.headers.at(-1)).toHaveProperty('X-Manage', 'manage-3')
    click('Volver a pedidos')
    click('Administrar')
    await settle()
    expect(front()).toHaveTextContent('Administrar necesita el PIN de un encargado.')
  })

  describe('minutes', () => {
    const minutes = () => screen.getByLabelText('Minutos para ocultar la pantalla')
    const saveMinutes = () => saveIn('Modo sin PIN')
    beforeEach(() => {
      backend.access.pinFree = true
    })

    it('are saved without a PIN', async () => {
      await open()
      expect(minutes()).toHaveValue('5')
      type('Minutos para ocultar la pantalla', '10')
      await saveMinutes()
      expect(dialogs()).toHaveLength(0)
      expect(sent()).toEqual([{ on: true, hideAfterMinutes: 10 }])
      expect(said()).toContain('Ajustes guardados')
      expect(minutes()).toHaveValue('10')
    })

    it.each(['0', '61', '1.5', 'abc', '', '-3'])('refuse %j at the field', async (wrong) => {
      await open()
      expect(minutes()).toHaveAccessibleDescription('Un número entero de 1 a 60.')
      type('Minutos para ocultar la pantalla', wrong)
      await saveMinutes()
      expect(minutes()).toHaveAccessibleDescription('Escriba un número entero de 1 a 60.')
      const form = within(minutes().closest('form')!)
      expect(form.queryByText('Un número entero de 1 a 60.')).not.toBeInTheDocument()
      expect(minutes()).toHaveFocus()
      expect(sent()).toEqual([])
    })

    it.each(['1', '60'])('accept %s', async (good) => {
      await open()
      type('Minutos para ocultar la pantalla', good)
      await saveMinutes()
      expect(sent()).toEqual([{ on: true, hideAfterMinutes: Number(good) }])
    })

    it('stay as typed when the save fails', async () => {
      await open()
      backend.unreachable('PUT', PIN_FREE)
      type('Minutos para ocultar la pantalla', '10')
      await saveMinutes()
      expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
      expect(minutes()).toHaveValue('10')
    })

    it('are kept while the mode is off and on again', async () => {
      backend.access.hideAfterMinutes = 12
      await open()
      // Not saved: turning the mode off doesn't save it.
      type('Minutos para ocultar la pantalla', '30')
      click(TURN_OFF)
      await inDialog(TURN_OFF)
      await press(MANAGER_PIN)
      await turnOn()
      expect(sent().at(-1)).toEqual({ on: true, hideAfterMinutes: 12 })
      expect(minutes()).toHaveValue('12')
    })
  })

  it('disables the PIN settings while it is on, and drops what was not saved there', async () => {
    const why = 'Para usar estos ajustes, primero vuelva a pedir PIN en «Modo sin PIN».'
    await open()
    expect(screen.queryByText(why)).not.toBeInTheDocument()
    fireEvent.click(requirePin())
    fireEvent.click(idleLock())
    await turnOn()
    const form = within(screen.getByRole('form', { name: 'PIN de los empleados' }))
    expect(requirePin()).toBeDisabled()
    expect(requirePin()).not.toBeChecked()
    expect(idleLock()).toBeDisabled()
    expect(idleLock()).not.toBeChecked()
    expect(form.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    expect(form.getByText(why)).toBeInTheDocument()

    click(TURN_OFF)
    await inDialog(TURN_OFF)
    await press(MANAGER_PIN)
    expect(screen.queryByText(why)).not.toBeInTheDocument()
    expect(requirePin()).toBeEnabled()
    expect(requirePin()).not.toBeChecked()
    fireEvent.click(requirePin())
    await save()
    expect(backend.access.requirePin).toBe(true)
  })

  it('drops what was not saved also when another window turns it on', async () => {
    await open()
    fireEvent.click(requirePin())
    backend.access = { ...backend.access, pinFree: true }
    act(() => FakeSocket.latest().receive({ seq: 1, type: 'access.changed' }))
    await settle()
    expect(requirePin()).toBeDisabled()
    expect(requirePin()).not.toBeChecked()
  })
})

describe('the duplicate window', () => {
  const SETTINGS = '/api/orders/settings'
  const LABEL = 'Minutos para avisar de un pedido repetido'
  const field = () => screen.getByLabelText(LABEL)
  const saveWindow = () => saveIn('Pedidos repetidos')
  async function openLoaded() {
    await open()
    await settle()
  }

  it('is shown, changed and confirmed', async () => {
    backend.orders = { ...backend.orders, duplicateMinutes: 20 }
    await openLoaded()
    expect(field()).toHaveValue('20')
    type(LABEL, ' 10 ')
    await saveWindow()
    expect(backend.writes).toEqual([{ method: 'PUT', path: SETTINGS, body: { duplicateMinutes: 10 } }])
    expect(screen.getAllByRole('status').map((s) => s.textContent).join('')).toContain('Ajustes guardados')
    expect(field()).toHaveValue('10')
  })

  it('is saved without touching other unsaved settings', async () => {
    await openLoaded()
    fireEvent.click(requirePin())
    type('Nombre del restaurante', 'Sabor')
    type(LABEL, '60')
    await saveWindow()
    expect(backend.writes.map((c) => c.path)).toEqual([SETTINGS])
    expect(requirePin()).toBeChecked()
    expect(screen.getByLabelText('Nombre del restaurante')).toHaveValue('Sabor')
  })

  it.each(['0', '61', '1,5', 'diez', ''])('is refused at its field when it is «%s»', async (minutes) => {
    await openLoaded()
    type(LABEL, minutes)
    await saveWindow()
    expect(backend.writes).toEqual([])
    expect(field()).toHaveAccessibleDescription('Escriba un número entero de 1 a 60.')
    expect(field()).toHaveFocus()
    type(LABEL, '1')
    expect(field()).toBeValid()
  })

  it('shows a change from another window, but not over something typed', async () => {
    await openLoaded()
    const changedElsewhere = async (seq: number, duplicateMinutes: number) => {
      backend.orders = { ...backend.orders, duplicateMinutes }
      act(() => FakeSocket.latest().receive({ seq, type: 'orders.changed' }))
      await settle()
    }
    await changedElsewhere(1, 30)
    expect(field()).toHaveValue('30')
    type(LABEL, '5')
    await changedElsewhere(2, 40)
    expect(field()).toHaveValue('5')
  })

  it('asks for the PIN when Administrar is locked, and stays as typed', async () => {
    await openLoaded()
    type(LABEL, '10')
    backend.refuse('PUT', SETTINGS, 403, 'manage_locked')
    await saveWindow()
    expect(front()).toHaveTextContent('PIN de encargado')
    backend.accept('PUT', SETTINGS)
    await press(MANAGER_PIN)
    expect(field()).toHaveValue('10')
    await saveWindow()
    expect(field()).toHaveValue('10')
    expect(backend.orders.duplicateMinutes).toBe(10)
  })

  it('says when it can not be loaded, and tries again', async () => {
    backend.unreachable('GET', '/api/orders')
    await openLoaded()
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los pedidos de hoy.')
    backend.accept('GET', '/api/orders')
    click('Reintentar')
    await settle()
    expect(field()).toHaveValue('15')
  })
})

describe('the order of the queue', () => {
  const SETTINGS = '/api/orders/settings'
  const option = (name: string) => screen.getByRole('radio', { name })
  const chosen = () =>
    ['Listos primero', 'Nuevos primero'].filter((name) => (option(name) as HTMLInputElement).checked)
  const saveOrder = () => saveIn('Orden de los pedidos')
  async function openLoaded() {
    await open()
    await settle()
  }

  it('shows the saved one, and what each one means', async () => {
    backend.orders = { ...backend.orders, queueOrder: 'new_first' }
    await openLoaded()
    expect(chosen()).toEqual(['Nuevos primero'])
    const orderOf = (name: string) => option(name).closest('label')!.querySelector('[data-order]')!.textContent
    expect(orderOf('Listos primero')).toBe('ListoNuevoPreparando')
    expect(orderOf('Nuevos primero')).toBe('NuevoPreparandoListo')
    expect(option('Listos primero')).toHaveAccessibleDescription(/^Los pedidos listos para entregar quedan arriba/)
  })

  it('is saved with its own button, without touching other unsaved settings', async () => {
    await openLoaded()
    expect(chosen()).toEqual(['Listos primero'])
    type('Minutos para avisar de un pedido repetido', '20')
    fireEvent.click(requirePin())
    fireEvent.click(option('Nuevos primero'))
    expect(backend.writes).toEqual([])
    await saveOrder()
    expect(backend.writes).toEqual([{ method: 'PUT', path: SETTINGS, body: { queueOrder: 'new_first' } }])
    expect(screen.getAllByRole('status').map((s) => s.textContent).join('')).toContain('Ajustes guardados')
    expect(chosen()).toEqual(['Nuevos primero'])
    expect(screen.getByLabelText('Minutos para avisar de un pedido repetido')).toHaveValue('20')
    expect(requirePin()).toBeChecked()
    expect(backend.orders.duplicateMinutes).toBe(15)
  })

  it('is not saved by leaving without Guardar', async () => {
    await openLoaded()
    fireEvent.click(option('Nuevos primero'))
    click('Volver a pedidos')
    await openManage()
    goTo('Ajustes')
    expect(chosen()).toEqual(['Listos primero'])
    expect(backend.writes).toEqual([])
  })

  it('stays as chosen when it can not be saved', async () => {
    await openLoaded()
    fireEvent.click(option('Nuevos primero'))
    backend.unreachable('PUT', SETTINGS)
    await saveOrder()
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(chosen()).toEqual(['Nuevos primero'])
    // Another choice is another try.
    fireEvent.click(option('Listos primero'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(option('Nuevos primero'))
    backend.accept('PUT', SETTINGS)
    await saveOrder()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(backend.orders.queueOrder).toBe('new_first')
  })

  it('asks for the PIN when Administrar is locked, and stays as chosen', async () => {
    await openLoaded()
    fireEvent.click(option('Nuevos primero'))
    backend.refuse('PUT', SETTINGS, 403, 'manage_locked')
    await saveOrder()
    expect(front()).toHaveTextContent('PIN de encargado')
    backend.accept('PUT', SETTINGS)
    await press(MANAGER_PIN)
    expect(chosen()).toEqual(['Nuevos primero'])
    await saveOrder()
    expect(backend.orders.queueOrder).toBe('new_first')
  })

  it('shows a change from another window, but not over a choice', async () => {
    await openLoaded()
    const changedElsewhere = async (seq: number, queueOrder: QueueOrder) => {
      backend.orders = { ...backend.orders, queueOrder }
      act(() => FakeSocket.latest().receive({ seq, type: 'orders.changed' }))
      await settle()
    }
    await changedElsewhere(1, 'new_first')
    expect(chosen()).toEqual(['Nuevos primero'])
    fireEvent.click(option('Listos primero'))
    await changedElsewhere(2, 'new_first')
    expect(chosen()).toEqual(['Listos primero'])
  })
})
