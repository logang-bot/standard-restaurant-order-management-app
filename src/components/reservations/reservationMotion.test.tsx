import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installPressOrigin } from '@/lib/pressOrigin'
import { FakeBackend } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import { putPlaces, stopWatchingMotions, watchMotions, type Motion } from '@/test/motions'
import { settle } from '@/test/renderApp'
import { fill, save } from '@/test/reservationForm'
import { openReservations } from '@/test/reservationsView'

let motions: Motion[]
let uninstall = () => {}
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 15), toFake: ['Date'] })
  FakeSocket.reset()
  await openReservations(new FakeBackend())
  motions = watchMotions()
  uninstall = installPressOrigin()
  putPlaces((element) => {
    if (element.matches('[data-slot="dialog-content"]')) return new DOMRect(300, 200, 400, 400)
    if (/^(Nueva reserva|Horario)/.test(element.textContent)) return new DOMRect(700, 100, 100, 40)
  })
})
afterEach(() => {
  uninstall()
  vi.useRealTimers()
  stopWatchingMotions()
})

const AT_THE_BUTTON = 'translate(250px, -280px) scale(0.25, 0.1)'
const zooms = () => motions.filter(({ element }) => element.dataset.slot === 'dialog-content').map(({ keyframes }) => keyframes)
async function press(name: RegExp) {
  await userEvent.setup({ delay: null, pointerEventsCheck: 0 }).click(screen.getByRole('button', { name }))
  await settle()
}

describe('the dialogs of Reservas', () => {
  it.each([/^Nueva reserva/, /^Horario/])('%s grows out of its button, and Volver takes it back there', async (name) => {
    await press(name)
    expect(zooms().at(-1)![0]!.transform).toBe(AT_THE_BUTTON)
    await press(/^Volver$/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(zooms().at(-1)!.at(-1)!.transform).toBe(AT_THE_BUTTON)
  })

  it('goes back to its button also when it is saved', async () => {
    await press(/^Nueva reserva/)
    fill({ name: 'Carla', phone: '70712345', time: '20' })
    await save()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(zooms().at(-1)!.at(-1)!.transform).toBe(AT_THE_BUTTON)
  })
})
