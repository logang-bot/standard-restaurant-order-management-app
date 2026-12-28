import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Reservation } from '@/lib/reservations'
import { FakeBackend, json } from '@/test/fakeBackend'
import { reservation, type SentReservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { announce } from '@/test/orderView'
import { chosenTables, fill, inForm, openChange, openNew, save, warnings } from '@/test/reservationForm'

const RESERVATIONS = '/api/reservations'
const FIRST = '/api/reservations/1'
const TERRACE = { id: 4, name: 'Terraza', seats: 6 }
const OTHERS = [{ id: 1, name: 'Mesa 1', seats: 4 }, { id: 2, name: 'Mesa 2', seats: 8 }]
const carla = { name: 'Carla', phone: '70712345', time: '20', people: '6' }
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

const saved = () => backend.reservations.all.at(-1)!

it('is not told that its own table is taken, and can be sent again', async () => {
  await openNew(backend, reservation(1, { customerName: 'Rosa', tables: OTHERS }))
  fill(carla)
  backend.loseAnswer('POST', RESERVATIONS)
  await save()
  await announce('reservations.changed')
  expect([chosenTables(), warnings()]).toEqual([['Terraza'], []])

  backend.answer('POST', RESERVATIONS, () => json(200, saved()))
  await save()
  expect(backend.writes[1]).toEqual(backend.writes[0])
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('is not told so either while the answer is on its way', async () => {
  await openNew(backend)
  fill(carla)
  let answer: (response: Response) => void
  backend.answer('POST', RESERVATIONS, (body) => {
    backend.reservations.save(body as SentReservation)
    return new Promise((resolve) => { answer = resolve })
  })
  await save()
  await announce('reservations.changed')
  expect([chosenTables(), warnings()]).toEqual([['Terraza'], []])
  await act(async () => answer(json(201, saved())))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('is told once the backend says that someone else has it', async () => {
  await openNew(backend)
  fill(carla)
  backend.unreachable('POST', RESERVATIONS)
  await save()
  backend.reservations.all = [reservation(1, { customerName: 'Rosa' })]
  backend.refuse('POST', RESERVATIONS, 409, 'reservation_table_unavailable', { tables: [TERRACE] })
  await save()
  expect([chosenTables(), warnings()]).toEqual([['Mesa 2'], ['Terraza ya no está libre a esa hora.']])
})

/** Moves *Carla*'s to 21:00, which is saved without an answer. The next one is
 *  refused with how it is by then. */
async function loseChange(now: () => Reservation = saved) {
  await openChange(backend)
  fill({ time: '21' })
  backend.loseAnswer('PUT', FIRST)
  await save()
  backend.refuse('PUT', FIRST, 409, 'reservation_changed', { reservation: now() })
}
const error = () => inForm().queryAllByRole('alert').at(-1)?.textContent
const ALREADY = 'Esta reserva ya se había guardado antes de estos cambios. Guárdelos para actualizarla.'

it('goes on from a change that was saved, when there are more changes', async () => {
  await loseChange()
  fill({ note: 'cumpleaños' })
  await save()
  expect(error()).toBe(ALREADY)
  backend.accept('PUT', FIRST)
  await save()
  expect(backend.writes.at(-1)!.body).toMatchObject({ version: 2, time: '21:00', note: 'cumpleaños' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('goes on from it also after another try that never arrived', async () => {
  await loseChange()
  const refused = saved()
  fill({ note: 'cumple' })
  backend.unreachable('PUT', FIRST)
  await save()
  fill({ note: 'cumpleaños' })
  backend.refuse('PUT', FIRST, 409, 'reservation_changed', { reservation: refused })
  await save()
  expect(error()).toBe(ALREADY)
})

it('still says when another window changed it', async () => {
  await loseChange(() => ({ ...saved(), version: 3, people: 2 }))
  fill({ note: 'cumpleaños' })
  await save()
  expect(error()).toBe('Esta reserva cambió en otra ventana, así que no se guardó nada. Cierre y vuelva a abrirla.')
})
