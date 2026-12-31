import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { hours } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { button, click, settle } from '@/test/renderApp'
import { chosenTables, field, fill, inForm, openChange, openNew, save } from '@/test/reservationForm'
import { TOMORROW } from '@/test/reservationsView'

let backend: FakeBackend
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), toFake: ['Date'] })
  FakeSocket.reset()
  backend = new FakeBackend()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function pressEnter() {
  fireEvent.submit(field('Hora').form!)
  await settle()
}
/** The press takes the focus from the field before the click arrives. */
async function clickSave() {
  fireEvent.blur(field('Hora'))
  await save()
}

it.each([
  ['Enter', pressEnter],
  ['a click', clickSave],
])('never saves another time than the one it read back, with %s', async (_, send) => {
  backend.reservations.usual = hours({ dinner: ['18:00', '02:00'] })
  await openNew(backend)
  fill({ name: 'Carla', phone: '70712345', time: '130' })
  expect(inForm().getAllByRole('status')[0]).toHaveTextContent('lunes 21 de diciembre, 13:00 · Almuerzo')
  await send()
  expect(backend.writes).toEqual([])
  expect(field('Hora')).toHaveAccessibleDescription('Escriba una hora como 20:00.')
  fill({ time: '1:30' })
  await send()
  expect(backend.writes[0]!.body).toMatchObject({ time: '01:30' })
})

describe('the list of times', () => {
  const by = { changedBy: { id: 2, name: 'Ana' }, changedAt: '2026-12-21T15:00:00.000Z' }
  const readBack = () => inForm().getAllByRole('status')[0]
  const openTimes = async () => {
    click('Elegir la hora')
    await settle()
  }
  const listed = () =>
    within(screen.getByRole('dialog', { name: 'Lista de horas' })).getAllByRole('button').map((time) => time.textContent)
  const chooseTomorrow = async () => {
    click(/^Elegir el día/)
    await settle()
    click('martes 22 de diciembre')
    await settle()
  }

  it('fills the field, reads the time back, suggests a table and is what is sent', async () => {
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345' })
    await openTimes()
    click('20:00')
    await settle()
    expect(field('Hora')).toHaveValue('20:00')
    expect(readBack()).toHaveTextContent('lunes 21 de diciembre, 20:00 · Cena')
    expect(chosenTables()).toEqual(['Mesa 1'])
    expect(button('Elegir la hora')).toHaveFocus()
    await save()
    expect(backend.writes[0]!.body).toMatchObject({ day: '2026-12-21', time: '20:00', tableIds: [1] })
  })

  it('takes away the error of a time outside the hours', async () => {
    await openNew(backend)
    fill({ time: '8' })
    expect(field('Hora')).toBeInvalid()
    await openTimes()
    click('20:00')
    await settle()
    expect(field('Hora')).toBeValid()
  })

  it('takes away the error of a missing time', async () => {
    await openNew(backend)
    fill({ name: 'Carla', phone: '70712345' })
    await save()
    expect(field('Hora')).toBeInvalid()
    await openTimes()
    click('20:00')
    await settle()
    expect(field('Hora')).toBeValid()
  })

  it('has the hours of the chosen day', async () => {
    backend.reservations.own[TOMORROW] = { hours: hours({ lunch: ['12:00', '14:00'], dinner: null }), by }
    await openNew(backend)
    await chooseTomorrow()
    await openTimes()
    expect(listed()).toEqual(['12:00', '12:30', '13:00', '13:30'])
  })

  it('does not open on a closed day', async () => {
    backend.reservations.own[TOMORROW] = { hours: hours({ lunch: null, dinner: null }), by }
    await openNew(backend)
    await chooseTomorrow()
    expect(button('Elegir la hora')).toBeDisabled()
    expect(inForm().getByText('Ese día no se toman reservas. Elija otro día.')).toBeInTheDocument()
  })

  it('leaves a typed time as it was with Esc, and the form open', async () => {
    await openNew(backend)
    fill({ name: 'Carla', time: '2015' })
    await openTimes()
    expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await settle()
    expect(screen.queryByRole('dialog', { name: 'Lista de horas' })).not.toBeInTheDocument()
    expect([field('Nombre del cliente').value, field('Hora').value]).toEqual(['Carla', '2015'])
  })

  it('shows the time of a reservation that is changed, and changes it', async () => {
    await openChange(backend)
    await openTimes()
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('20:00')
    click('21:00')
    await settle()
    await save()
    expect(backend.writes[0]!.body).toMatchObject({ time: '21:00' })
  })
})
