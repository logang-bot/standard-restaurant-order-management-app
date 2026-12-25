import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { es } from '@/strings/es'
import { BEFORE_RESTORE, DEC_18, FakeBackend, backupStatus, json } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'

const pickFolder = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: pickFolder }))

const info = { kind: 'ready', baseUrl: 'http://127.0.0.1:4000', token: 'secret' } as const
const createSocket = (url: string) => new FakeSocket(url)

let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  pickFolder.mockReset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
/** The live event carries the status without the list. */
const statusEvent = (seq: number) => ({
  seq,
  type: 'backups.status_changed',
  data: { ...backend.status, backups: undefined },
})

async function renderApp() {
  render(<App info={info} createSocket={createSocket} />)
  act(() => FakeSocket.latest().open())
  await waitFor(() => expect(backend.calls.some((c) => c.path === '/api/backups')).toBe(true))
  await act(async () => {})
}

async function renderScreen() {
  await renderApp()
  click('Administrar')
  await screen.findByRole('heading', { name: 'Copias de seguridad' })
}

describe('Manage area', () => {
  it('opens on Copias de seguridad and returns to the orders', async () => {
    await renderScreen()
    const nav = screen.getByRole('navigation', { name: 'Administrar' })
    expect(within(nav).getByRole('button', { name: 'Copias de seguridad' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    click('Volver a pedidos')
    expect(screen.queryByRole('heading', { name: 'Copias de seguridad' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('keeps unsaved settings when it is opened again', async () => {
    backend.status = backupStatus({
      warning: 'stale',
      restoreNotice: {
        restoredTakenAt: DEC_18.takenAt,
        newest: { ...BEFORE_RESTORE, kind: 'before_restore' },
      },
    })
    await renderScreen()
    click('Cambiar')
    fireEvent.change(screen.getByLabelText('Días que se guardan'), { target: { value: '90' } })
    const days = () => screen.getByLabelText('Días que se guardan')

    click('Administrar')
    expect(days()).toHaveValue(90)
    click(es.backups.warning.stale)
    expect(days()).toHaveValue(90)
    click(es.backups.notice.seeBackups)
    expect(days()).toHaveValue(90)

    // Asking for the newest backup opens its confirmation, every time.
    for (let i = 0; i < 2; i++) {
      click(es.backups.notice.restoreNewest)
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(days()).toHaveValue(90)
    }
  })

  it('keeps the header with the connection state', async () => {
    await renderScreen()
    act(() => FakeSocket.latest().drop())
    expect(within(screen.getByRole('banner')).getByRole('status')).toHaveTextContent(
      'Sin conexión, reintentando…',
    )
  })
})

describe('backup settings', () => {
  it('are read-only with the hint until Cambiar', async () => {
    await renderScreen()
    expect(screen.getByText('/media/usb/Copias')).toBeInTheDocument()
    expect(screen.getByText('30 días')).toBeInTheDocument()
    expect(screen.getByText(es.backups.folderHint)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    click('Cambiar')
    expect(screen.getByLabelText('Carpeta')).toHaveValue('/media/usb/Copias')
    expect(screen.getByLabelText('Días que se guardan')).toHaveValue(30)
  })

  it('Cancelar sends nothing and shows the old values', async () => {
    await renderScreen()
    click('Cambiar')
    fireEvent.change(screen.getByLabelText('Carpeta'), { target: { value: '/otra' } })
    click('Cancelar')
    expect(screen.getByText('/media/usb/Copias')).toBeInTheDocument()
    expect(backend.writes).toHaveLength(0)
  })

  it('Guardar sends one request and confirms it', async () => {
    await renderScreen()
    backend.answer('PUT', '/api/backups/settings', () => {
      backend.status = backupStatus({ keepDays: 90 })
      return json(200, backend.status)
    })
    click('Cambiar')
    fireEvent.change(screen.getByLabelText('Días que se guardan'), { target: { value: '90' } })
    click('Guardar')
    expect(await screen.findByText('Cambios guardados')).toBeInTheDocument()
    expect(screen.getByText('90 días')).toBeInTheDocument()
    expect(screen.queryByLabelText('Carpeta')).not.toBeInTheDocument()
    expect(backend.writes).toEqual([
      {
        method: 'PUT',
        path: '/api/backups/settings',
        body: { folder: '/media/usb/Copias', keepDays: 90 },
      },
    ])
  })

  it('asks before lowering the days', async () => {
    await renderScreen()
    backend.answer('PUT', '/api/backups/settings', () => json(200, backupStatus({ keepDays: 10 })))
    const lower = () => {
      fireEvent.change(screen.getByLabelText('Días que se guardan'), { target: { value: '10' } })
      click('Guardar')
    }
    click('Cambiar')
    lower()
    let dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('más de 10 días')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(backend.writes).toHaveLength(0)
    expect(screen.getByLabelText('Días que se guardan')).toHaveValue(10)

    lower()
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Cambios guardados')).toBeInTheDocument()
    expect(backend.writes).toHaveLength(1)
  })

  it('keeps the input when the save is refused', async () => {
    await renderScreen()
    backend.refuse('PUT', '/api/backups/settings', 400, 'backup_folder_invalid')
    click('Cambiar')
    fireEvent.change(screen.getByLabelText('Carpeta'), { target: { value: '/no/existe' } })
    click('Guardar')
    expect(await screen.findByText(es.errors.backup_folder_invalid!)).toBeInTheDocument()
    expect(screen.getByLabelText('Carpeta')).toHaveValue('/no/existe')
  })

  it.each(['', '0', '1', '366', '2.5'])('refuses "%s" days without asking or saving', async (days) => {
    await renderScreen()
    click('Cambiar')
    const field = screen.getByLabelText('Días que se guardan')
    fireEvent.change(field, { target: { value: days } })
    click('Guardar')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(backend.writes).toHaveLength(0)
    expect(screen.getByRole('alert')).toHaveTextContent('Escriba un número entero de 2 a 365.')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('Escriba un número entero de 2 a 365.')

    fireEvent.change(field, { target: { value: '60' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(field).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a folder error at the folder', async () => {
    await renderScreen()
    backend.refuse('PUT', '/api/backups/settings', 400, 'backup_folder_invalid')
    click('Cambiar')
    click('Guardar')
    await screen.findByRole('alert')
    expect(screen.getByLabelText('Carpeta')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Carpeta')).toHaveAccessibleDescription(
      es.errors.backup_folder_invalid!,
    )
    expect(screen.getByLabelText('Días que se guardan')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('uses the system folder picker in the desktop app', async () => {
    ;(window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
    await renderScreen()
    click('Cambiar')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    pickFolder.mockResolvedValueOnce(null) // the picker was cancelled
    click('Elegir carpeta…')
    await waitFor(() => expect(pickFolder).toHaveBeenCalledTimes(1))
    expect(screen.getByText('/media/usb/Copias')).toBeInTheDocument()

    pickFolder.mockResolvedValueOnce('D:\\Copias José')
    click('Elegir carpeta…')
    expect(await screen.findByText('D:\\Copias José')).toBeInTheDocument()
    expect(pickFolder).toHaveBeenLastCalledWith(expect.objectContaining({ directory: true }))
  })
})

describe('status and list', () => {
  it('shows the last success and the backups, newest first', async () => {
    await renderScreen()
    expect(screen.getByText('hace un momento')).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: 'Copias guardadas' })).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('25 dic')
    expect(items[0]).toHaveTextContent('18:30')
    expect(items[0]).toHaveTextContent('1,2 MB')
    expect(items[0]).toHaveTextContent('Antes de restaurar')
    expect(items[0]).toHaveTextContent('18 dic')
    expect(items[1]).toHaveTextContent('40 KB')
    expect(items[1]).not.toHaveTextContent('Antes de restaurar')
    expect(screen.getByText(es.backups.restoreHint)).toBeInTheDocument()
  })

  it('shows the last error as Spanish text next to the last success', async () => {
    backend.status = backupStatus({
      lastError: { at: new Date().toISOString(), code: 'backup_folder_unavailable' },
    })
    await renderScreen()
    expect(screen.getByText(es.errors.backup_folder_unavailable!, { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('hace un momento').length).toBeGreaterThan(0)
  })

  it('offers nothing to restore when the folder is unreachable', async () => {
    backend.status = backupStatus({ folderReachable: false, backups: [] })
    await renderScreen()
    expect(screen.getByText(es.backups.folderUnreachable)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Restaurar/ })).not.toBeInTheDocument()
  })

  it('asks for a folder first when none is set', async () => {
    backend.status = backupStatus({ folder: null, folderReachable: false, backups: [] })
    await renderScreen()
    expect(screen.getByText('Primero elija una carpeta.')).toBeInTheDocument()
    expect(screen.queryByText(es.backups.empty)).not.toBeInTheDocument()
  })

  it('backs up once however often the button is clicked', async () => {
    await renderScreen()
    let finish = () => {}
    backend.answer(
      'POST',
      '/api/backups',
      () =>
        new Promise((resolve) => {
          finish = () => resolve(json(201, { backup: DEC_18, status: backend.status }))
        }),
    )
    click('Hacer copia ahora')
    fireEvent.click(screen.getByRole('button', { name: /copia/i, busy: true }))
    expect(screen.getByRole('button', { name: /copia/i, busy: true })).toBeDisabled()
    await act(async () => finish())
    expect(await screen.findByText(es.backups.backupDone)).toBeInTheDocument()
    expect(button('Hacer copia ahora')).toBeEnabled()
    expect(backend.writes).toHaveLength(1)
  })

  it('shows why a backup failed', async () => {
    await renderScreen()
    backend.refuse('POST', '/api/backups', 409, 'backup_in_progress')
    click('Hacer copia ahora')
    expect(await screen.findByText(es.errors.backup_in_progress!)).toBeInTheDocument()
  })
})

describe('restore dialog', () => {
  const restorePath = `/api/backups/${DEC_18.name}/restore`

  async function openDialog() {
    await renderScreen()
    click('Restaurar la copia del 18 dic, 14:30')
    return screen.findByRole('dialog')
  }

  it('explains the change, and Cancelar does nothing', async () => {
    const dialog = await openDialog()
    expect(dialog).toHaveTextContent('18 dic, 14:30')
    expect(dialog).toHaveTextContent('se reemplazarán')
    expect(dialog).toHaveTextContent('Antes de restaurar')
    expect(dialog).toHaveTextContent('se reiniciará')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(backend.writes).toHaveLength(0)
  })

  it('sends one request and shows Restaurando… until the app is back', async () => {
    const dialog = await openDialog()
    backend.answer('POST', restorePath, () => json(202, {}))
    const confirm = within(dialog).getByRole('button', { name: 'Restaurar' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    expect(await screen.findByText('Restaurando…')).toBeInTheDocument()
    expect(backend.writes.map((c) => c.path)).toEqual([restorePath])

    // In a browser the page survives the restart.
    vi.useFakeTimers()
    act(() => FakeSocket.latest().drop())
    act(() => vi.advanceTimersByTime(700))
    act(() => FakeSocket.latest().open())
    vi.useRealTimers()
    await waitFor(() => expect(screen.queryByText('Restaurando…')).not.toBeInTheDocument())
  })

  it('returns to the screen when the backup is refused', async () => {
    const dialog = await openDialog()
    backend.refuse('POST', restorePath, 422, 'backup_invalid')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restaurar' }))
    expect(await screen.findByText(es.errors.backup_invalid!)).toBeInTheDocument()
    expect(screen.queryByText('Restaurando…')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Copias de seguridad' })).toBeInTheDocument()
  })
})

describe('header warning', () => {
  it('is absent while backups are fine', async () => {
    await renderApp()
    expect(screen.queryByText(es.backups.warning.no_folder)).not.toBeInTheDocument()
    expect(screen.queryByText(es.backups.warning.stale)).not.toBeInTheDocument()
  })

  it('opens the Backups screen when no folder is set', async () => {
    backend.status = backupStatus({ folder: null, warning: 'no_folder', backups: [] })
    await renderApp()
    click(es.backups.warning.no_folder)
    expect(await screen.findByRole('heading', { name: 'Copias de seguridad' })).toBeInTheDocument()
  })

  it('clears live after a backup', async () => {
    backend.status = backupStatus({ warning: 'stale' })
    await renderApp()
    expect(button(es.backups.warning.stale)).toBeInTheDocument()
    backend.status = backupStatus()
    act(() => FakeSocket.latest().receive(statusEvent(1)))
    expect(screen.queryByText(es.backups.warning.stale)).not.toBeInTheDocument()
    await act(async () => {})
  })

  it('reloads after resync', async () => {
    await renderApp()
    backend.status = backupStatus({ warning: 'stale' })
    act(() => FakeSocket.latest().receive({ seq: 9, type: 'resync' }))
    expect(await screen.findByText(es.backups.warning.stale)).toBeInTheDocument()
  })
})

describe('restored-data notice', () => {
  const withNotice = (newest: boolean) =>
    backupStatus({
      restoreNotice: {
        restoredTakenAt: DEC_18.takenAt,
        newest: newest
          ? { name: BEFORE_RESTORE.name, takenAt: BEFORE_RESTORE.takenAt, kind: 'before_restore' }
          : null,
      },
    })
  const notice = () => screen.getByRole('region', { name: 'Datos restaurados' })

  it('shows on the order view and in Manage without blocking either', async () => {
    backend.status = withNotice(true)
    await renderApp()
    expect(notice()).toHaveTextContent('18 dic, 14:30')
    expect(notice()).toHaveTextContent('25 dic, 18:30')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    click('Ver copias de seguridad')
    expect(await screen.findByRole('heading', { name: 'Copias de seguridad' })).toBeInTheDocument()
    expect(notice()).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers no newer backup when there is none', async () => {
    backend.status = withNotice(false)
    await renderApp()
    expect(notice()).toHaveTextContent('18 dic, 14:30')
    expect(screen.queryByRole('button', { name: 'Restaurar la copia más reciente' })).not.toBeInTheDocument()
  })

  it.each(['orders', 'manage'])('opens the confirmation for the newest backup from %s', async (from) => {
    backend.status = withNotice(true)
    await renderApp()
    if (from === 'manage') click('Administrar')
    click('Restaurar la copia más reciente')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('25 dic, 18:30')
    expect(backend.writes).toHaveLength(0)
  })

  it('disappears after Seguir con estos datos', async () => {
    backend.status = withNotice(true)
    await renderApp()
    const path = '/api/backups/restore-notice/dismiss'
    backend.answer('POST', path, () => {
      backend.status = backupStatus()
      return json(200, backend.status)
    })
    click('Seguir con estos datos')
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Datos restaurados' })).not.toBeInTheDocument(),
    )
    expect(backend.writes.map((c) => c.path)).toEqual([path])
  })
})
