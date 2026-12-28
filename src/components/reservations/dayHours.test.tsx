import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, refusal } from '@/test/fakeBackend'
import { hours, reservation } from '@/test/fakeReservations'
import { FakeSocket } from '@/test/fakeSocket'
import { said } from '@/test/orderView'
import { button, click, front, inFront, settle } from '@/test/renderApp'
import { group, openReservations } from '@/test/reservationsView'

const PATH = '/api/reservations/days/2026-12-21/hours'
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

async function open() {
  await openReservations(backend, reservation(1))
  click('Horario')
}
/** The switch and the times of lunch or dinner. */
const shift = (name: string) => within(inFront().getByRole('group', { name }))
const times = (name: string) => shift(name).queryAllByRole<HTMLInputElement>('textbox').map((field) => field.value)
const typeIn = (name: string, label: string, value: string) =>
  fireEvent.change(shift(name).getByLabelText(label), { target: { value } })
const toggle = (name: string) => fireEvent.click(shift(name).getByRole('switch'))
async function save() {
  click('Guardar')
  await settle()
}
/** Refuses until that number is confirmed. */
function leaveOut(...counts: number[]) {
  backend.answer('PUT', PATH, (body) => {
    const { confirmed } = body as { confirmed: number }
    const count = counts.length > 1 && confirmed === 0 ? counts.shift()! : counts[0]!
    if (confirmed >= count) return new Response(null, { status: 204 })
    return refusal(409, 'hours_leave_reservations_out', { count, day: '2026-12-21' })
  })
}

describe('the hours of a day', () => {
  it('open with the ones it has', async () => {
    await open()
    expect(front()).toHaveAccessibleName('Horario del lunes 21 de diciembre')
    expect([times('Almuerzo'), times('Cena')]).toEqual([['11:00', '16:00'], ['18:00', '23:00']])
    expect(screen.queryByRole('button', { name: 'Volver al horario habitual' })).not.toBeInTheDocument()
  })

  it('turn a shift off', async () => {
    await open()
    toggle('Cena')
    expect(shift('Cena').getByText('No se toman reservas.')).toBeInTheDocument()
    await save()
    expect(backend.writes).toEqual([{ method: 'PUT', path: PATH, body: { hours: hours({ dinner: null }), confirmed: 0 } }])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(said()).toContain('Horario guardado')
    expect(screen.getByText(/^Horario propio de este día\. Lo cambió Ana el 21 dic/)).toBeInTheDocument()
  })

  it('are written as times, however they were typed', async () => {
    await open()
    typeIn('Cena', 'Desde', '1930')
    typeIn('Cena', 'Hasta', '1')
    await save()
    expect(backend.writes[0]!.body).toEqual({ hours: hours({ dinner: ['19:30', '01:00'] }), confirmed: 0 })
  })

  it.each([
    ['Almuerzo', 'Hasta', '10', 'Tiene que terminar después de las 11:00, y a más tardar a las 04:00.'],
    ['Cena', 'Desde', 'ocho', 'Escriba una hora como 20:00.'],
    ['Almuerzo', 'Hasta', '19:00', 'El almuerzo tiene que terminar antes de que empiece la cena.'],
  ])('say at %s, %s that «%s» is wrong, and send nothing', async (name, label, typed, text) => {
    await open()
    typeIn(name, label, typed)
    await save()
    const field = shift(name).getByLabelText(label)
    expect(field).toHaveAccessibleDescription(text)
    expect(field).toHaveFocus()
    expect(backend.writes).toEqual([])
    typeIn(name, label, '15')
    expect(field).toBeValid()
  })

  it('send nothing when nothing changed', async () => {
    await openReservations(backend, reservation(1))
    act(() => button('Horario').focus())
    click('Horario')
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(backend.writes).toEqual([])
    await waitFor(() => expect(button('Horario')).toHaveFocus())
  })

  it('go back to the usual ones', async () => {
    const by = { changedBy: { id: 2, name: 'Ana' }, changedAt: new Date(2026, 11, 20, 15, 30).toISOString() }
    backend.reservations.own['2026-12-21'] = { hours: hours({ dinner: null }), by }
    await open()
    expect(inFront().getByText(/Lo cambió Ana el 20 dic, 15:30/)).toBeInTheDocument()
    click('Volver al horario habitual')
    await settle()
    expect(backend.writes.map(({ body }) => body)).toEqual([{ hours: null, confirmed: 0 }])
    expect(said()).toContain('Horario guardado')
    expect(group('Cena')).toHaveTextContent('18:00 a 23:00')
  })

  it('can not be changed on a past day', async () => {
    await openReservations(backend, reservation(1))
    click('Día anterior')
    await settle()
    expect(screen.queryByRole('button', { name: 'Horario' })).not.toBeInTheDocument()
  })

  it('keep what was typed after a failure', async () => {
    await open()
    typeIn('Cena', 'Hasta', '22')
    backend.answer('PUT', PATH, () => Promise.reject(new TypeError('fetch failed')))
    await save()
    expect(inFront().getByRole('alert')).toHaveTextContent('No hay conexión')
    expect(times('Cena')).toEqual(['18:00', '22'])
  })
})

describe('hours that leave reservations out', () => {
  it('ask first, and change nothing when going back', async () => {
    leaveOut(3)
    await open()
    toggle('Cena')
    await save()
    expect(front()).toHaveTextContent('3 reservas quedan fuera de este horario. No se cancelan: hay que llamar a esos clientes.')
    fireEvent.click(inFront().getByRole('button', { name: 'Cancelar' }))
    await settle()
    expect(front()).toHaveAccessibleName('Horario del lunes 21 de diciembre')
    expect(backend.writes).toHaveLength(1)
  })

  it('are saved with the number that was confirmed', async () => {
    leaveOut(3)
    await open()
    toggle('Cena')
    await save()
    click('Guardar igual')
    await settle()
    expect(backend.writes.at(-1)!.body).toEqual({ hours: hours({ dinner: null }), confirmed: 3 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ask again when one more arrived meanwhile', async () => {
    leaveOut(3, 4)
    await open()
    toggle('Cena')
    await save()
    click('Guardar igual')
    await settle()
    expect(front()).toHaveTextContent('4 reservas quedan fuera')
    expect(button('Guardar igual')).toHaveFocus()
    click('Guardar igual')
    await settle()
    expect(backend.writes.map(({ body }) => (body as { confirmed: number }).confirmed)).toEqual([0, 3, 4])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
