import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, json } from '@/test/fakeBackend'
import { amount, noSales, sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { button, goTo, settle } from '@/test/renderApp'
import { asDesktopApp, exportButton, exportSales, hold, holdExport, said, sentExports } from '@/test/salesExport'
import { choosePeriod, figures, onSalesDay, openSales } from '@/test/salesScreen'

const choosePlace = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: choosePlace }))

const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' }
const OF_NOVEMBER = 'ventas-2026-11-01-a-2026-11-30.xlsx'
const OF_TODAY = 'ventas-2026-12-30.xlsx'
let backend: FakeBackend
let leaveDesktop: () => void

beforeEach(() => {
  FakeSocket.reset()
  onSalesDay()
  leaveDesktop = asDesktopApp()
  choosePlace.mockReset().mockImplementation(async ({ defaultPath }) => `/home/rosa/${defaultPath}`)
  backend = new FakeBackend()
  backend.sales.of['period=last_month'] = sampleSales({ ...NOVEMBER, ...amount(90, 900_000) })
})
afterEach(() => {
  leaveDesktop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const problem = () => screen.queryByRole('alert')?.textContent
const suggested = () => choosePlace.mock.calls.map(([{ defaultPath }]) => defaultPath)

describe('Exportar a Excel', () => {
  it('suggests a name with the days in view, and says which file was saved', async () => {
    await openSales(backend)
    await choosePeriod('Mes pasado')
    await exportSales()
    expect(choosePlace).toHaveBeenCalledWith({
      title: 'Guardar las ventas en Excel',
      defaultPath: OF_NOVEMBER,
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    })
    expect(sentExports(backend)).toEqual([{ ...NOVEMBER, path: `/home/rosa/${OF_NOVEMBER}` }])
    expect(said()).toBe(`Archivo guardado: ${OF_NOVEMBER}`)
  })

  it('suggests only one day for a single one', async () => {
    await openSales(backend)
    await exportSales()
    expect(suggested()).toEqual([OF_TODAY])
  })

  it('does and says nothing when no place is chosen', async () => {
    choosePlace.mockResolvedValue(null)
    await openSales(backend)
    const before = figures()
    await exportSales()
    expect([sentExports(backend), said(), problem(), figures()]).toEqual([[], '', undefined, before])
    expect(exportButton()).toHaveTextContent('Exportar a Excel')
  })

  it('says the name that the backend gave it', async () => {
    choosePlace.mockResolvedValue('/home/rosa/diciembre')
    backend.answer('POST', '/api/sales/export', () => json(201, { file: 'diciembre.xlsx' }))
    await openSales(backend)
    await exportSales()
    expect(said()).toBe('Archivo guardado: diciembre.xlsx')
  })

  it('has the sales in view while others load', async () => {
    await openSales(backend)
    backend.sales.answer = (query) => (query === 'period=last_month' ? new Promise(() => {}) : undefined)
    await choosePeriod('Mes pasado')
    await exportSales()
    expect(sentExports(backend)).toMatchObject([{ from: '2026-12-30', to: '2026-12-30' }])
  })

  it('takes away what it said before it asks for the next place', async () => {
    await openSales(backend)
    await exportSales()
    const choose = hold<string | null>((answer) => choosePlace.mockReturnValueOnce(answer))
    await exportSales()
    expect([said(), exportButton()!.textContent]).toEqual(['', 'Exportar a Excel'])
    await choose(null)
    expect(said()).toBe('')
  })

  it('stays after the days of Otras fechas, and exports them', async () => {
    await openSales(backend)
    await choosePeriod('Mes pasado')
    backend.sales.of['from=2026-11-01&to=2026-11-30'] = sampleSales(NOVEMBER)
    await choosePeriod('Otras fechas')
    const until = button(/^Hasta/)
    expect(until.compareDocumentPosition(exportButton()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await exportSales()
    expect(suggested()).toEqual([OF_NOVEMBER])
  })
})

describe('when there is something to export', () => {
  it('is there when every order was cancelled', async () => {
    backend.sales.of['period=today'] = noSales({ cancelled: { orders: 1, reasons: [{ reason: 'x', orders: 1 }], others: 0 } })
    await openSales(backend)
    expect(exportButton()).toBeInTheDocument()
  })

  it('is not there without orders', async () => {
    backend.sales.of['period=today'] = noSales()
    await openSales(backend)
    expect(exportButton()).not.toBeInTheDocument()
  })

  it('is not there when the sales could not be loaded', async () => {
    backend.refuse('GET', '/api/sales', 500, 'internal')
    await openSales(backend)
    expect(problem()).toContain('No se pudieron cargar las ventas')
    expect(exportButton()).not.toBeInTheDocument()
  })
})

describe('while the file is made', () => {
  it('says so from when the place is chosen until it is complete, and keeps the focus', async () => {
    const choose = hold<string>((answer) => choosePlace.mockReturnValueOnce(answer))
    const finish = holdExport(backend)
    await openSales(backend)
    exportButton()!.focus()
    await exportSales()
    expect(exportButton()).toHaveTextContent('Exportar a Excel')
    await choose('/a.xlsx')
    expect(exportButton()).toHaveTextContent('Generando archivo…')
    expect(exportButton()).toHaveAttribute('aria-busy', 'true')
    expect([exportButton()!.querySelector('.animate-spin') !== null, document.activeElement]).toEqual([true, exportButton()])
    await finish('a.xlsx')
    expect(exportButton()).toHaveTextContent('Exportar a Excel')
    expect([said(), document.activeElement]).toEqual(['Archivo guardado: a.xlsx', exportButton()])
  })

  it('makes one file for a double click, and does nothing with a click meanwhile', async () => {
    const finish = holdExport(backend)
    await openSales(backend)
    fireEvent.click(exportButton()!, { detail: 1 })
    fireEvent.click(exportButton()!, { detail: 2 })
    await settle()
    await exportSales()
    await finish('a.xlsx')
    expect([choosePlace.mock.calls.length, sentExports(backend).length]).toEqual([1, 1])
  })

  it('goes on with its days when another period is chosen', async () => {
    const finish = holdExport(backend)
    await openSales(backend)
    await choosePeriod('Mes pasado')
    await exportSales()
    await choosePeriod('Hoy')
    expect([figures()[1], exportButton()!.textContent]).toEqual(['3', 'Generando archivo…'])
    await finish(OF_NOVEMBER)
    expect([sentExports(backend).length, said()]).toEqual([1, `Archivo guardado: ${OF_NOVEMBER}`])
  })

  it('still says it, and how it ended, with a period without orders', async () => {
    backend.sales.of['period=yesterday'] = noSales({ from: '2026-12-29', to: '2026-12-29' })
    const finish = holdExport(backend)
    await openSales(backend)
    await exportSales()
    await choosePeriod('Ayer')
    expect(exportButton()).toHaveTextContent('Generando archivo…')
    await finish(OF_TODAY)
    expect([exportButton(), said()]).toEqual([null, `Archivo guardado: ${OF_TODAY}`])
    await choosePeriod('Hoy')
    expect(exportButton()).toHaveTextContent('Exportar a Excel')
  })

  it.each(['before', 'after'])('is as it was when someone comes back from another section %s it ends', async (when) => {
    const finish = holdExport(backend)
    await openSales(backend)
    await exportSales()
    goTo('Productos')
    if (when === 'after') await finish('a.xlsx')
    goTo('Ventas')
    await settle()
    expect([exportButton()!.textContent, said()]).toEqual(
      when === 'after' ? ['Exportar a Excel', 'Archivo guardado: a.xlsx'] : ['Generando archivo…', ''],
    )
  })
})

describe('when it can not be saved', () => {
  it('says what to check, and can be used again', async () => {
    backend.refuse('POST', '/api/sales/export', 409, 'sales_export_failed')
    await openSales(backend)
    await exportSales()
    expect(problem()).toBe(
      'No se pudo guardar el archivo. Compruebe que la carpeta exista y que el archivo no esté abierto en otro programa.',
    )
    backend.accept('POST', '/api/sales/export')
    await exportSales()
    expect([problem(), said()]).toEqual([undefined, `Archivo guardado: ${OF_TODAY}`])
  })

  it('says it when the system can not open its dialog', async () => {
    choosePlace.mockRejectedValueOnce(new Error('not allowed'))
    await openSales(backend)
    await exportSales()
    expect(problem()).toContain('Ocurrió un error. Intente de nuevo.')
  })
})
