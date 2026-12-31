import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { sampleSales } from '@/test/fakeSales'
import { FakeSocket } from '@/test/fakeSocket'
import { exportSales, said } from '@/test/salesExport'
import { choosePeriod, onSalesDay, openSales } from '@/test/salesScreen'

const NAME = 'ventas-2026-11-01-a-2026-11-30.xlsx'
let given: { name: string; type: string }[]

beforeEach(() => {
  FakeSocket.reset()
  onSalesDay()
  given = []
  // jsdom has neither files to give nor a folder for them.
  URL.createObjectURL = (file) => `blob:${(file as Blob).type}`
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    given.push({ name: this.download, type: this.href })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})

it('downloads the same file in a browser, and says so', async () => {
  const backend = new FakeBackend()
  backend.sales.of['period=last_month'] = sampleSales({ from: '2026-11-01', to: '2026-11-30' })
  await openSales(backend)
  await choosePeriod('Mes pasado')
  await exportSales()
  const [asked] = backend.calls.filter(({ method }) => method === 'POST').slice(-1)
  expect(asked).toMatchObject({ path: '/api/sales/export/download', body: { from: '2026-11-01', to: '2026-11-30' } })
  expect(given).toEqual([{ name: NAME, type: 'blob:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }])
  expect(said()).toBe(`Archivo descargado: ${NAME}`)
})
