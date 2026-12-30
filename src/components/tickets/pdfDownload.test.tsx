import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, orderList, refusal, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { openCounter } from '@/test/orderView'
import { click, front, inFront, press, reduceMotion, settle } from '@/test/renderApp'

const DOWNLOAD = '/api/orders/12/ticket/pdf/download'
const NAME = 'talonario-2026-12-20-N12.pdf'
const pdf = () => new Response('%PDF-1.7', { status: 200, headers: { 'Content-Type': 'application/pdf' } })

let backend: FakeBackend
/** The files that the browser was given, by name. */
let downloads: { name: string; url: string }[]
let given: Blob[]

beforeEach(async () => {
  FakeSocket.reset()
  reduceMotion()
  downloads = []
  given = []
  // jsdom has neither files to give nor a folder for them.
  URL.createObjectURL = (file) => `blob:${given.push(file as Blob)}`
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, url: this.href })
  })
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(12, { customerName: 'Carla' })])
  backend.answer('POST', DOWNLOAD, pdf)
  await openCounter(backend)
  fireEvent.click(screen.getByRole('button', { name: /^Más opciones del pedido/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ticket' }))
  await settle()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(URL, 'createObjectURL')
  Reflect.deleteProperty(URL, 'revokeObjectURL')
})

/** The other one is about printing. */
const pdfStatus = () => inFront().getAllByRole('status')[0]!
const asked = () => backend.calls.filter(({ path }) => path === DOWNLOAD)
const generate = async () => {
  click('Generar PDF')
  await settle()
}

describe('Generar PDF in a browser', () => {
  it('downloads what the backend made, with the date and the number in its name', async () => {
    await generate()
    expect(downloads).toEqual([{ name: NAME, url: 'blob:1' }])
    expect(given[0]!.type).toBe('application/pdf')
    expect(pdfStatus()).toHaveTextContent(`PDF descargado: ${NAME}`)
  })

  it('downloads it once for a double click, and stays open until it ends', async () => {
    const finish = vi.fn<(response: Response) => void>()
    backend.answer('POST', DOWNLOAD, () => new Promise((resolve) => finish.mockImplementation(resolve)))
    const button = inFront().getByRole('button', { name: 'Generar PDF' })
    fireEvent.click(button, { detail: 1 })
    fireEvent.click(button, { detail: 2 })
    await press('Escape')
    expect(front()).toHaveTextContent('Guardando PDF…')
    await act(async () => finish(pdf()))
    await settle()
    expect(asked()).toHaveLength(1)
    expect(downloads).toHaveLength(1)
  })

  it('says why it failed, downloads nothing, and can be used again', async () => {
    backend.answer('POST', DOWNLOAD, () => refusal(500, 'internal'))
    await generate()
    expect(inFront().getByRole('alert')).toHaveTextContent('Ocurrió un error interno')
    expect(downloads).toEqual([])
    backend.answer('POST', DOWNLOAD, pdf)
    await generate()
    expect(inFront().queryByRole('alert')).not.toBeInTheDocument()
    expect(downloads).toHaveLength(1)
  })
})
