import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FakeBackend } from '@/test/fakeBackend'
import { hours } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { settle } from '@/test/renderApp'
import { field, fill, inForm, openNew, save } from '@/test/reservationForm'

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
