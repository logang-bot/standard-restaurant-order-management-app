import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { es } from '@/strings/es'
import { BEFORE_RESTORE, DEC_18, FakeBackend, backupStatus } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { click, enterPin, goTo, nav, openManage, renderApp, settle } from '@/test/renderApp'

let backend: FakeBackend
beforeEach(() => {
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => vi.unstubAllGlobals())

const selected = () =>
  within(nav())
    .getAllByRole('button')
    .filter((b) => b.getAttribute('aria-current') === 'page')
    .map((b) => b.textContent)
const heading = () => screen.getByRole('heading', { level: 2 }).textContent

describe('Manage area', () => {
  it('opens on Productos and returns to the orders', async () => {
    await renderApp(backend)
    await openManage()
    expect(selected()).toEqual(['Productos'])
    expect(heading()).toBe('Productos')
    click('Volver a pedidos')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(heading()).toBe('Pedidos de hoy')
  })

  it('switches section, with only the open one reachable', async () => {
    await renderApp(backend)
    await openManage()
    goTo('Categorías')
    expect(selected()).toEqual(['Categorías'])
    // Finds a single heading, table and main button: the rest is hidden.
    expect(heading()).toBe('Categorías')
    expect(screen.getByRole('table')).toHaveAccessibleName('Categorías')
    expect(screen.queryByRole('button', { name: 'Nuevo producto' })).not.toBeInTheDocument()
  })

  it('stays on the open section when Administrar is clicked again', async () => {
    await renderApp(backend)
    await openManage()
    goTo('Categorías')
    await openManage()
    expect(selected()).toEqual(['Categorías'])
  })

  it.each([
    ['the header warning', es.backups.warning.stale],
    ['the restored-data notice', es.backups.notice.seeBackups],
  ])('opens Copias de seguridad from %s, whatever was open', async (_, link) => {
    backend.status = backupStatus({
      warning: 'stale',
      restoreNotice: { restoredTakenAt: DEC_18.takenAt, newest: null },
    })
    await renderApp(backend)
    click(link)
    await settle()
    await enterPin()
    expect(selected()).toEqual(['Copias de seguridad'])
    goTo('Categorías')
    click(link)
    expect(selected()).toEqual(['Copias de seguridad'])
    expect(heading()).toBe('Copias de seguridad')
  })

  it('keeps unsaved input while switching sections', async () => {
    await renderApp(backend)
    await openManage()
    goTo('Copias de seguridad')
    click('Cambiar')
    fireEvent.change(screen.getByLabelText('Días que se guardan'), { target: { value: '90' } })
    goTo('Productos')
    expect(heading()).toBe('Productos')
    goTo('Copias de seguridad')
    expect(screen.getByLabelText('Días que se guardan')).toHaveValue(90)
  })

  it('asks about a restore once, not again on every visit', async () => {
    backend.status = backupStatus({
      restoreNotice: {
        restoredTakenAt: DEC_18.takenAt,
        newest: { ...BEFORE_RESTORE, kind: 'before_restore' },
      },
    })
    await renderApp(backend)
    await openManage()
    click(es.backups.notice.restoreNewest)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    goTo('Productos')
    goTo('Copias de seguridad')
    click(es.backups.notice.seeBackups)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the header with the connection state', async () => {
    await renderApp(backend)
    await openManage()
    act(() => FakeSocket.latest().drop())
    expect(within(screen.getByRole('banner')).getByRole('status')).toHaveTextContent(
      'Sin conexión, reintentando…',
    )
  })
})

describe('the navigation of Administrar', () => {
  const mark = () => nav().querySelector<HTMLElement>('span[aria-hidden="true"]')!

  it('has an icon for each section, which a screen reader does not read', async () => {
    await renderApp(backend)
    await openManage()
    const sections = within(nav()).getAllByRole('button')
    expect(sections.map((b) => b.textContent)).toEqual([
      'Volver a pedidos', 'Productos', 'Categorías', 'Mesas', 'Empleados', 'Ventas', 'Talonarios', 'Copias de seguridad', 'Ajustes',
    ])
    for (const section of sections) {
      expect(section.querySelectorAll('svg')).toHaveLength(1)
      expect(section.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
      expect(section).toHaveAccessibleName(section.textContent)
    }
  })

  it('slides its mark to the chosen section', async () => {
    await renderApp(backend)
    await openManage()
    expect(mark().style.getPropertyValue('--at')).toBe('0')
    goTo('Mesas')
    expect(mark().style.getPropertyValue('--at')).toBe('2')
    expect(selected()).toEqual(['Mesas'])
  })
})
