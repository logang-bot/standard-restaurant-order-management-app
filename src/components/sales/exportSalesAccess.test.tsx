import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANAGER_PIN, type FakeBackend } from '@/test/fakeBackend'
import { askManage, goTo, press, settle, startApp } from '@/test/renderApp'
import { EXPORT, asDesktopApp, exportButton, exportSales, hold, holdExport, said, sentExports } from '@/test/salesExport'
import { SalesWithoutPin, asksForPin, dialogs, enterSalesPin, pass } from '@/test/salesPinFree'
import { figures } from '@/test/salesScreen'

const choosePlace = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: choosePlace }))

const NAME = 'ventas-2026-12-30.xlsx'
let app: SalesWithoutPin
let backend: FakeBackend
let leaveDesktop: () => void

beforeEach(() => {
  app = new SalesWithoutPin()
  backend = app.backend
  leaveDesktop = asDesktopApp()
  choosePlace.mockReset().mockImplementation(async ({ defaultPath }) => `/home/rosa/${defaultPath}`)
})
afterEach(() => {
  leaveDesktop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const problem = () => screen.queryByRole('alert', { hidden: true })

/** *Ventas* in the usual mode, with the PIN of Administrar. */
async function openWithThePinOfAdministrar() {
  backend.access.pinFree = false
  await startApp(backend)
  await askManage()
  await press(MANAGER_PIN)
  goTo('Ventas')
  await settle()
}

async function openWithThePinOfTheSales() {
  await app.open()
  await enterSalesPin()
}

describe.each([
  ['the usual mode', openWithThePinOfAdministrar],
  ['the PIN-free mode', openWithThePinOfTheSales],
])('exporting in %s', (_, open) => {
  it('asks for no other PIN', async () => {
    await open()
    await exportSales()
    expect([dialogs().length, sentExports(backend).length, said()]).toEqual([0, 1, `Archivo guardado: ${NAME}`])
  })

  it('finishes a file while the sales are locked, and says so after the PIN', async () => {
    const finish = holdExport(backend)
    await open()
    await exportSales()
    pass(5)
    await settle()
    expect([figures(), exportButton(), said()]).toEqual([[], null, ''])
    await finish(NAME)
    expect(said()).toBe('')
    if (asksForPin()) await enterSalesPin()
    else await press(MANAGER_PIN)
    expect([said(), exportButton()!.textContent]).toEqual([`Archivo guardado: ${NAME}`, 'Exportar a Excel'])
  })
})

describe('when the sales lock with the system\'s dialog open', () => {
  it('makes no file and asks for the PIN again, without any error', async () => {
    const choose = hold<string>((answer) => choosePlace.mockReturnValueOnce(answer))
    await openWithThePinOfTheSales()
    await exportSales()
    pass(5)
    await settle()
    await choose('/a.xlsx')
    expect(backend.headers.at(-1)).not.toHaveProperty('X-Manage')
    expect([asksForPin(), problem()]).toEqual([true, null])
    await enterSalesPin()
    expect([said(), problem(), exportButton()!.textContent]).toEqual(['', null, 'Exportar a Excel'])
  })

  it('leaves it to the lock of Administrar in the usual mode', async () => {
    const choose = hold<string>((answer) => choosePlace.mockReturnValueOnce(answer))
    await openWithThePinOfAdministrar()
    backend.refuse('POST', EXPORT, 403, 'manage_locked')
    await exportSales()
    pass(5)
    await settle()
    await choose('/a.xlsx')
    expect([dialogs().length, problem()]).toEqual([1, null])
    await press(MANAGER_PIN)
    expect([figures()[1], said(), problem()]).toEqual(['3', '', null])
  })
})

describe('a refusal for lack of access', () => {
  it('locks the sales when the backend asks for the PIN', async () => {
    await openWithThePinOfTheSales()
    backend.refuse('POST', EXPORT, 403, 'pin_required')
    await exportSales()
    expect([asksForPin(), figures(), problem(), said()]).toEqual([true, [], null, ''])
  })

  it('also when another window has just turned the PIN-free mode on', async () => {
    await openWithThePinOfAdministrar()
    backend.access = { ...backend.access, pinFree: true }
    backend.sales.openedBy(undefined)
    await exportSales()
    await settle()
    expect([asksForPin(), figures(), problem()]).toEqual([true, [], null])
  })

  it('is not offered before the PIN', async () => {
    await app.open()
    expect(exportButton()).not.toBeInTheDocument()
  })
})
