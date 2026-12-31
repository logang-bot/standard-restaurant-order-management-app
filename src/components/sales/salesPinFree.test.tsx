import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PIN, MANAGER_PIN, json, type FakeBackend } from '@/test/fakeBackend'
import { button, click, front, goTo, inFront, press, settle, type } from '@/test/renderApp'
import { SalesWithoutPin, asksForPin, dialogs, enterSalesPin } from '@/test/salesPinFree'
import { askedSales, figures, hasAmounts, period } from '@/test/salesScreen'

const TODAY = ['Bs 100,00', '3', 'Bs 33,33']
let app: SalesWithoutPin
let backend: FakeBackend

beforeEach(() => {
  app = new SalesWithoutPin()
  backend = app.backend
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Ventas in the PIN-free mode', () => {
  it('opens without any figure, and says why', async () => {
    await app.open()
    expect(dialogs()).toHaveLength(0)
    expect(screen.getByText('Las ventas necesitan el PIN de un encargado.')).toBeInTheDocument()
    expect([figures(), hasAmounts(), askedSales(backend)]).toEqual([[], false, []])
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('shows the sales after the PIN, without another click, and with the focus on the period', async () => {
    await app.open()
    click('Ver ventas')
    await settle()
    expect(front()).toHaveTextContent('Esta acción necesita el PIN de un encargado.')
    expect(hasAmounts()).toBe(false)
    await press(MANAGER_PIN)
    expect([dialogs().length, figures()]).toEqual([0, TODAY])
    await act(() => new Promise((resolve) => setTimeout(resolve)))
    expect(period('Hoy')).toHaveFocus()
  })

  it.each(['Cancelar', 'Escape'])('stays as it was with %s', async (how) => {
    await app.open()
    click('Ver ventas')
    await settle()
    if (how === 'Escape') await press(how)
    else fireEvent.click(inFront().getByRole('button', { name: how }))
    await settle()
    expect([dialogs().length, asksForPin(), figures()]).toEqual([0, true, []])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(button('Ver ventas')).toHaveFocus()
  })

  it('refuses a PIN that is not a manager\'s, and can be tried again', async () => {
    await app.open()
    await enterSalesPin(PIN)
    expect(inFront().getAllByRole('status')[0]).toHaveTextContent('PIN incorrecto')
    expect(figures()).toEqual([])
    await press(MANAGER_PIN)
    expect(figures()).toEqual(TODAY)
  })

  it('says it when the PIN could not be checked', async () => {
    await app.open()
    backend.unreachable('POST', '/api/manage')
    await enterSalesPin()
    expect(dialogs()).toHaveLength(0)
    expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(asksForPin()).toBe(true)
  })

  it('asks for the new PIN after Olvidé mi PIN, and only then shows them', async () => {
    await app.open()
    click('Ver ventas')
    await settle()
    await recover()
    expect([front().textContent!.includes('Ingrese el PIN nuevo para terminar'), figures()]).toEqual([true, []])
    await press('7777')
    expect(figures()).toEqual(TODAY)
  })

  it('ends what the recovery code opened when the pad is left', async () => {
    await app.open()
    click('Ver ventas')
    await settle()
    await recover()
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(backend.calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/manage' })
    expect(asksForPin()).toBe(true)
  })

  it('leaves the other sections without a PIN', async () => {
    await app.open()
    goTo('Productos')
    click('Editar Silpancho')
    expect(front()).toHaveAccessibleName('Editar producto')
  })
})

const typeInFront = (field: string | RegExp, value: string) =>
  fireEvent.change(inFront().getByLabelText(field), { target: { value } })

function acceptTheCode() {
  backend.answer('POST', '/api/manage/recover', () => {
    backend.managerPin = '7777'
    return json(200, { token: 'recovered', recoveryCode: 'K7QF-9XHM-2RTW' })
  })
}

/** With the recovery code, up to the pad that asks for the new PIN. */
async function recover() {
  acceptTheCode()
  click('Olvidé mi PIN')
  type('Código de recuperación', 'AAAA-BBBB-CCCC')
  for (const field of [/^PIN nuevo/, 'Repita el PIN']) typeInFront(field, '7777')
  click('Cambiar PIN')
  await settle()
  click('Ya lo anoté')
  await settle()
}
