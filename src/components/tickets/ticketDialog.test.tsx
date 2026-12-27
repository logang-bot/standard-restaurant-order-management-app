import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/lib/orders'
import { FakeBackend, json, orderList, refusal, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { announce, openCounter } from '@/test/orderView'
import { click, front, inFront, press, reduceMotion, settle } from '@/test/renderApp'
import { TicketPaper } from './TicketPaper'

const choosePlace = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: choosePlace }))

const PDF = '/api/orders/12/ticket/pdf'
const PLACE = '/home/ana/talonario-2026-12-20-N12.pdf'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  choosePlace.mockReset()
  ;(window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {}
  backend = new FakeBackend()
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
})

/** Opens the ticket of an order from its card, as *Ana*. */
async function openTicket(changes: Partial<Order> = {}) {
  backend.orders = orderList([sampleOrder(12, { customerName: 'Carla', ...changes })])
  await openCounter(backend)
  await openFromCard()
}
async function openFromCard() {
  fireEvent.click(screen.getByRole('button', { name: /^Más opciones del pedido/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ticket' }))
  await settle()
}
const dialogs = () => screen.queryAllByRole('dialog')
const title = () => inFront().getByRole('heading').textContent
const paper = () => inFront().getByRole('region', { name: 'Texto del ticket' })
const lines = () => [...paper().querySelectorAll('p')].map((line) => line.textContent)
const buttons = () => inFront().getAllByRole('button').map((button) => button.textContent)
const savePdf = async () => {
  click('Generar PDF')
  await settle()
}
const sentPdfs = () => backend.calls.filter((call) => call.path === PDF).map((call) => call.body)

describe('TicketPaper', () => {
  it('paints each line with its spaces and its bold, and hides the rules from screen readers', () => {
    const texts = [' 1  Api        Bs 6,50', '-'.repeat(32), '', 'TOTAL          Bs 6,50']
    const ticket = { paperMm: 58, columns: 32, lines: texts.map((text) => ({ text, bold: text.startsWith('TOTAL') })) }
    const { container } = render(<TicketPaper ticket={ticket} />)
    const painted = [...container.querySelectorAll('p')]
    expect(painted.map((line) => line.textContent)).toEqual(texts)
    expect(painted.every((line) => line.className.includes('whitespace-pre'))).toBe(true)
    expect(painted.map((line) => line.className.includes('font-bold'))).toEqual([false, false, false, true])
    expect(painted.map((line) => line.getAttribute('aria-hidden'))).toEqual([null, 'true', null, null])
    expect(painted[0]!.parentElement!.style.width).toBe('32ch')
  })
})

describe('the ticket of an order', () => {
  it('has its number, lines, status and paper width, and nothing to print with', async () => {
    await openTicket()
    expect(title()).toBe('Ticket del pedido #12')
    expect(lines()).toContain('Cliente: Carla')
    expect(front()).toHaveTextContent('Nuevo')
    expect(front()).toHaveTextContent('Vista previa · papel de 80 mm')
    expect(buttons()).toEqual(['Generar PDF', 'Cerrar'])
    expect(front()).not.toHaveTextContent('Falta el nombre')
  })

  it('says the date of an order of another day', async () => {
    await openTicket({ businessDay: '2026-12-19' })
    expect(title()).toMatch(/^Ticket del pedido #12 · 19 dic/)
  })

  it('says outside the ticket that the restaurant has no name', async () => {
    backend.restaurant = { name: null, hasData: true }
    await openTicket()
    expect(front()).toHaveTextContent('Falta el nombre del restaurante. Escríbalo en Administrar → Ajustes.')
    expect(paper()).not.toHaveTextContent('Falta el nombre')
  })

  it('can be tried again when it does not load', async () => {
    backend.unreachable('GET', '/api/orders/12/ticket')
    await openTicket()
    expect(inFront().getByRole('alert')).toHaveTextContent('No se pudo cargar el ticket.')
    expect(buttons()).toEqual(['Reintentar', 'Cerrar'])
    backend.accept('GET', '/api/orders/12/ticket')
    click('Reintentar')
    await settle()
    expect(lines()).toContain('Cliente: Carla')
    expect(buttons()).toEqual(['Generar PDF', 'Cerrar'])
  })

  it('shows what another window changes meanwhile', async () => {
    await openTicket()
    backend.finish(12, { status: 'cancelled', cancelReason: 'Pedido repetido' })
    await announce('orders.changed')
    expect(lines()).toContain('Motivo: Pedido repetido')
    expect(front()).toHaveTextContent('Anulado')
    backend.ticketOptions = { header: '', footer: 'Gracias', paperMm: 58 }
    await announce('restaurant.changed')
    expect(lines().at(-1)).toBe('Gracias')
    expect(front()).toHaveTextContent('papel de 58 mm')
  })

  it.each([
    ['Cerrar', () => click('Cerrar')],
    ['Esc', () => press('Escape')],
  ])('closes with %s and gives the focus back to its card', async (_how, close) => {
    await openTicket()
    await close()
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(dialogs()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Más opciones del pedido #12' })).toHaveFocus()
  })

  it('stays open with a click outside, which can be the second one of a double click', async () => {
    await openTicket()
    const outside = document.querySelector('[data-slot="dialog-overlay"]')!
    fireEvent.pointerDown(outside)
    fireEvent.click(outside, { detail: 2 })
    await settle()
    expect(dialogs()).toHaveLength(1)
  })
})

describe('Generar PDF', () => {
  it('suggests a name with the date and the number, and says which file was saved', async () => {
    choosePlace.mockResolvedValueOnce(PLACE)
    await openTicket()
    await savePdf()
    expect(choosePlace).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: 'talonario-2026-12-20-N12.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] }),
    )
    expect(sentPdfs()).toEqual([{ path: PLACE }])
    expect(inFront().getByRole('status')).toHaveTextContent('PDF guardado: talonario-2026-12-20-N12.pdf')
  })

  it('says the name that the backend gave it', async () => {
    choosePlace.mockResolvedValueOnce('/home/ana/carla')
    await openTicket()
    backend.answer('POST', PDF, () => json(201, { file: 'carla.pdf' }))
    await savePdf()
    expect(inFront().getByRole('status')).toHaveTextContent('PDF guardado: carla.pdf')
  })

  it('does nothing when no place is chosen', async () => {
    choosePlace.mockResolvedValueOnce(null)
    await openTicket()
    await savePdf()
    expect(sentPdfs()).toEqual([])
    expect(inFront().getByRole('status')).toBeEmptyDOMElement()
    expect(inFront().queryByRole('alert')).not.toBeInTheDocument()
    expect(dialogs()).toHaveLength(1)
  })

  it('asks for the place once for a double click, and is busy until the end', async () => {
    const choose = vi.fn<(path: string) => void>()
    choosePlace.mockReturnValueOnce(new Promise((resolve) => choose.mockImplementation(resolve)))
    await openTicket()
    const button = inFront().getByRole('button', { name: 'Generar PDF' })
    fireEvent.click(button, { detail: 1 })
    fireEvent.click(button, { detail: 2 })
    await settle()
    expect(choosePlace).toHaveBeenCalledTimes(1)
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toBeEnabled()
    await act(async () => choose(PLACE))
    await settle()
    expect(button).toHaveAttribute('aria-busy', 'false')
    expect(sentPdfs()).toHaveLength(1)
  })

  it('says that it is being saved from when the place is chosen until the end', async () => {
    const choose = vi.fn<(path: string) => void>()
    const finish = vi.fn<(response: Response) => void>()
    choosePlace.mockReturnValueOnce(new Promise((resolve) => choose.mockImplementation(resolve)))
    await openTicket()
    backend.answer('POST', PDF, () => new Promise((resolve) => finish.mockImplementation(resolve)))
    await savePdf()
    expect(buttons()).toEqual(['Generar PDF', 'Cerrar'])
    await act(async () => choose(PLACE))
    expect(buttons()).toEqual(['Guardando PDF…', 'Cerrar'])
    await act(async () => finish(json(201, { file: 'carla.pdf' })))
    await settle()
    expect(buttons()).toEqual(['Generar PDF', 'Cerrar'])
  })

  it('can not be closed while the place is being chosen', async () => {
    const choose = vi.fn<(path: string | null) => void>()
    choosePlace.mockReturnValueOnce(new Promise((resolve) => choose.mockImplementation(resolve)))
    await openTicket()
    await savePdf()
    await press('Escape')
    expect(dialogs()).toHaveLength(1)
    expect(inFront().getByRole('button', { name: 'Cerrar' })).toBeDisabled()
    await act(async () => choose(null))
    click('Cerrar')
    expect(dialogs()).toHaveLength(0)
  })

  it('stays open while the file is being written, to say how it ended', async () => {
    const finish = vi.fn<(response: Response) => void>()
    choosePlace.mockResolvedValueOnce(PLACE)
    await openTicket()
    backend.answer('POST', PDF, () => new Promise((resolve) => finish.mockImplementation(resolve)))
    await savePdf()
    await press('Escape')
    expect(dialogs()).toHaveLength(1)
    await act(async () => finish(refusal(409, 'ticket_pdf_failed')))
    await settle()
    expect(inFront().getByRole('alert')).toHaveTextContent('No se pudo guardar el PDF.')
    await press('Escape')
    expect(dialogs()).toHaveLength(0)
  })

  it.each([
    ['ticket_pdf_failed', 409, /^No se pudo guardar el PDF\. Compruebe que la carpeta exista/],
    ['internal', 500, /^Ocurrió un error interno/],
  ])('says why it failed with %s, and can be used again', async (code, status, text) => {
    choosePlace.mockResolvedValue(PLACE)
    await openTicket()
    backend.refuse('POST', PDF, status, code)
    await savePdf()
    expect(inFront().getByRole('alert')).toHaveTextContent(text)
    backend.accept('POST', PDF)
    await savePdf()
    expect(inFront().queryByRole('alert')).not.toBeInTheDocument()
    expect(inFront().getByRole('status')).toHaveTextContent('PDF guardado')
  })

  it('says so when the system can not open its dialog', async () => {
    choosePlace.mockRejectedValueOnce(new Error('not allowed'))
    await openTicket()
    await savePdf()
    expect(inFront().getByRole('alert')).toHaveTextContent('Ocurrió un error. Intente de nuevo.')
  })

  it('asks who is working when the session ended meanwhile, and keeps the ticket', async () => {
    choosePlace.mockResolvedValue(PLACE)
    await openTicket()
    backend.answer('POST', PDF, () => refusal(403, 'session_required'))
    await savePdf()
    expect(front()).toHaveTextContent('¿Quién está atendiendo?')
    fireEvent.click(inFront().getByRole('button', { name: /^Ana/ }))
    await settle()
    expect(title()).toBe('Ticket del pedido #12')
    expect(inFront().getByRole('alert')).toHaveTextContent('Elija quién está atendiendo e intente de nuevo.')
  })

  it('is not offered in a browser', async () => {
    delete (window as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
    await openTicket()
    expect(buttons()).toEqual(['Cerrar'])
  })
})
