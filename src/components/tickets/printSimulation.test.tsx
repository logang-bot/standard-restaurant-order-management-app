import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FakeBackend, orderList, sampleOrder } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { stopWatchingMotions, watchMotions } from '@/test/motions'
import { announce, openCounter } from '@/test/orderView'
import { click, front, inFront, press, reduceMotion, settle } from '@/test/renderApp'

const RESULT = 'Simulación: no salió ningún papel. Todavía no hay una impresora conectada.'
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  watchMotions()
  backend = new FakeBackend()
  backend.orders = orderList([sampleOrder(12, { customerName: 'Carla' })])
})
afterEach(stopWatchingMotions)

async function openTicket() {
  await openCounter(backend)
  fireEvent.click(screen.getByRole('button', { name: /^Más opciones del pedido/ }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Ver ticket' }))
  await settle()
}
const feeding = () => front().querySelectorAll('.animate-feed')
/** jsdom has no `AnimationEvent`, so there React waits for the older name. */
const paperIsOut = () => {
  for (const type of ['animationend', 'webkitAnimationEnd']) fireEvent(feeding()[0]!, new Event(type, { bubbles: true }))
}
const isBusy = () => inFront().getByRole('button', { name: /^(Imprimir|Simulando)/ }).getAttribute('aria-busy')
const printer = () => inFront().getByText('Impresora (simulación)').closest('[data-open]')!.getAttribute('data-open')

describe('Imprimir', () => {
  it('has the ticket come out of a printer, and then says that it was a simulation', async () => {
    await openTicket()
    expect(printer()).toBe('false')
    expect(front()).not.toHaveTextContent(RESULT)
    click('Imprimir')
    expect(printer()).toBe('true')
    expect(isBusy()).toBe('true')
    expect(feeding()).toHaveLength(1)
    expect(feeding()[0]).toHaveTextContent('Cliente: Carla')
    expect(front()).not.toHaveTextContent(RESULT)
    paperIsOut()
    expect(feeding()).toHaveLength(0)
    expect(isBusy()).toBe('false')
    expect(inFront().getByText(RESULT).closest('[role="status"]')).not.toBeNull()
  })

  it('never says that something was printed, nor that it is a copy', async () => {
    await openTicket()
    for (let n = 0; n < 2; n++) {
      click('Imprimir')
      paperIsOut()
    }
    expect(front()).not.toHaveTextContent(/\bimpreso\b|COPIA/i)
  })

  it('sends nothing to the backend', async () => {
    await openTicket()
    const before = backend.calls.length
    click('Imprimir')
    paperIsOut()
    await settle()
    expect(backend.calls).toHaveLength(before)
  })

  it('takes away what it said when it starts again', async () => {
    await openTicket()
    click('Imprimir')
    paperIsOut()
    click('Imprimir')
    expect(front()).not.toHaveTextContent(RESULT)
    expect(feeding()).toHaveLength(1)
  })

  it('ignores a click while the paper comes out', async () => {
    await openTicket()
    click('Imprimir')
    const paper = feeding()[0]
    click(/^Simulando/)
    expect(feeding()[0]).toBe(paper)
    paperIsOut()
    expect(front()).toHaveTextContent(RESULT)
  })

  it('starts at the top of a ticket that was scrolled, where the printer is', async () => {
    await openTicket()
    const region = inFront().getByRole('region', { name: 'Texto del ticket' })
    region.scrollTop = 200
    click('Imprimir')
    expect(region.scrollTop).toBe(0)
  })

  it('does not keep the ticket open', async () => {
    await openTicket()
    click('Imprimir')
    await press('Escape')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('goes on when the order changes meanwhile', async () => {
    await openTicket()
    click('Imprimir')
    backend.finish(12, { status: 'cancelled', cancelReason: 'Pedido repetido' })
    await announce('orders.changed')
    expect(feeding()[0]).toHaveTextContent('Motivo: Pedido repetido')
  })

  it('says it at once with reduced motion', async () => {
    reduceMotion()
    await openTicket()
    click('Imprimir')
    expect(feeding()).toHaveLength(0)
    expect(front()).toHaveTextContent(RESULT)
  })

  it('is not offered when there is no ticket to print', async () => {
    backend.unreachable('GET', '/api/orders/12/ticket')
    await openTicket()
    expect(inFront().queryByRole('button', { name: 'Imprimir' })).not.toBeInTheDocument()
  })
})
