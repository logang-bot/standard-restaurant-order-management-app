import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeBackend, MANAGER_PIN, NOBODY, json, sampleAccess } from '@/test/fakeBackend'
import { FakeSocket } from '@/test/fakeSocket'
import {
  askManage, button, click, goTo, inFront, press, reduceMotion, row, settle, startApp, type,
} from '@/test/renderApp'

const MINUTE = 60_000
let backend: FakeBackend

beforeEach(() => {
  FakeSocket.reset()
  reduceMotion()
  backend = new FakeBackend()
  backend.access = sampleAccess({ pinFree: true })
  // The rest stays real, so answers arrive.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pass = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * MINUTE))
/** The laptop sleeps: time passes, but no timer runs. */
const sleep = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE)
const cover = () => screen.queryByText('Pantalla oculta')
const dialogs = () => screen.queryAllByRole('dialog', { hidden: true })
const price = () => screen.getByLabelText(/^Precio/)

const POINTER = ['pointerDown', 'mouseDown', 'pointerUp', 'mouseUp', 'click'] as const
/** A whole click on `element`, as a browser delivers it. */
const tap = (element: Element) => {
  for (const event of POINTER) fireEvent[event](element)
}
/** A key pressed and let go. */
function tapKey(key: string) {
  const at = document.activeElement ?? document.body
  fireEvent.keyDown(at, { key, code: key })
  fireEvent.keyUp(document.activeElement ?? document.body, { key, code: key })
}

async function withAna() {
  await startApp(backend)
  fireEvent.click(inFront().getByRole('button', { name: /^Ana/ }))
  await settle()
}
/** Administrar with *Silpancho* open, a new price typed and the cursor in it. */
async function editing() {
  await withAna()
  await askManage()
  click('Editar Silpancho')
  type(/^Precio/, '42')
  price().focus()
}
async function changedElsewhere(changes: Partial<typeof backend.access>) {
  backend.access = { ...backend.access, ...changes }
  act(() => FakeSocket.latest().receive({ seq: 1, type: 'access.changed' }))
  await settle()
}

describe('hiding the screen in the PIN-free mode', () => {
  it('waits for the minutes chosen, counted from the last use', async () => {
    backend.access.hideAfterMinutes = 10
    await withAna()
    pass(9)
    expect(cover()).not.toBeInTheDocument()
    tapKey('a')
    pass(9)
    expect(cover()).not.toBeInTheDocument()
    pass(1)
    expect(cover()).toBeInTheDocument()
    expect(screen.getByText('Toque cualquier tecla o haga clic para seguir donde estaba.')).toBeInTheDocument()
  })

  it('does not count moving the mouse as use, and that does not show it either', async () => {
    await withAna()
    pass(4)
    fireEvent.pointerMove(document.body)
    pass(1)
    expect(cover()).toBeInTheDocument()
    fireEvent.pointerMove(document.body)
    fireEvent.mouseMove(document.body)
    expect(cover()).toBeInTheDocument()
  })

  it('does nothing with the mode off', async () => {
    backend.access.pinFree = false
    await withAna()
    pass(120)
    expect(cover()).not.toBeInTheDocument()
  })

  it('does nothing during the setup', async () => {
    backend.access = NOBODY
    backend.restaurant = { name: null, hasData: false }
    await startApp(backend)
    pass(120)
    expect(cover()).not.toBeInTheDocument()
  })

  it('also hides the question of who is working', async () => {
    await startApp(backend)
    pass(5)
    expect(cover()).toBeInTheDocument()
    tapKey('a')
    expect(cover()).not.toBeInTheDocument()
    expect(dialogs()).toHaveLength(1)
  })

  it('keeps the same current user, and hides again later', async () => {
    await withAna()
    for (let i = 0; i < 2; i++) {
      pass(5)
      expect(cover()).toBeInTheDocument()
      tapKey('a')
      expect(cover()).not.toBeInTheDocument()
      expect(button('Ana')).toBeInTheDocument()
    }
    expect(backend.calls.some((c) => c.method === 'DELETE')).toBe(false)
  })

  it('is above every dialog, and can be clicked over one', async () => {
    await editing()
    pass(5)
    const box = cover()!.closest('[role="alert"]')!
    expect(box.parentElement).toBe(document.body)
    expect(box).toHaveClass('pointer-events-auto', 'fixed', 'inset-0', 'z-60')
    // An open dialog makes everything else ignore the pointer.
    expect(document.body.style.pointerEvents).toBe('none')
  })

  it('ends when another window turns the mode off', async () => {
    await withAna()
    pass(5)
    await changedElsewhere({ pinFree: false })
    expect(cover()).not.toBeInTheDocument()
    pass(60)
    expect(cover()).not.toBeInTheDocument()
  })

  it('follows new minutes from another window', async () => {
    await withAna()
    await changedElsewhere({ hideAfterMinutes: 1 })
    pass(1)
    expect(cover()).toBeInTheDocument()
  })
})

describe('waking up after sleep', () => {
  it('hides the screen as soon as the mouse moves', async () => {
    await withAna()
    sleep(6)
    act(() => void fireEvent.pointerMove(document.body))
    expect(cover()).toBeInTheDocument()
  })

  it('hides it before the first click counts, and the next one shows it', async () => {
    await editing()
    sleep(6)
    tap(button('Guardar cambios'))
    await settle()
    expect(cover()).toBeInTheDocument()
    expect(backend.writes).toEqual([])
    tap(cover()!)
    expect(cover()).not.toBeInTheDocument()
  })

  it('hides it before the first key counts', async () => {
    await editing()
    sleep(6)
    tapKey('Escape')
    expect(cover()).toBeInTheDocument()
    expect(dialogs()).toHaveLength(1)
  })
})

describe('showing the screen again', () => {
  it('needs the whole click, and presses nothing under it', async () => {
    await editing()
    pass(5)
    const save = screen.getByRole('button', { name: 'Guardar cambios', hidden: true })
    fireEvent.pointerDown(save)
    fireEvent.mouseDown(save)
    fireEvent.pointerUp(save)
    fireEvent.mouseUp(save)
    expect(cover()).toBeInTheDocument()
    fireEvent.click(save)
    expect(cover()).not.toBeInTheDocument()
    await settle()
    expect(backend.writes).toEqual([])
    expect(price()).toHaveValue('42')
  })

  it('works with the other mouse buttons and with scrolling', async () => {
    await withAna()
    pass(5)
    fireEvent.pointerDown(cover()!, { button: 2 })
    fireEvent(cover()!, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 2 }))
    expect(cover()).not.toBeInTheDocument()
    pass(5)
    fireEvent.wheel(cover()!)
    expect(cover()).not.toBeInTheDocument()
  })

  it('does not type the key, and leaves the cursor where it was', async () => {
    await editing()
    pass(5)
    const typed = fireEvent.keyDown(price(), { key: '5', code: 'Digit5' })
    expect(typed, 'its default action, typing, was prevented').toBe(false)
    expect(cover()).not.toBeInTheDocument()
    expect(price()).toHaveFocus()
    fireEvent.keyUp(price(), { key: '5', code: 'Digit5' })
    // The next one is typed.
    expect(fireEvent.keyDown(price(), { key: '5', code: 'Digit5' })).toBe(true)
  })

  it('keeps the cursor where it was after a click', async () => {
    await editing()
    pass(5)
    // The browser would move the focus on this one.
    fireEvent.pointerDown(cover()!)
    expect(fireEvent.mouseDown(cover()!)).toBe(false)
    fireEvent.click(cover()!)
    expect(price()).toHaveFocus()
  })

  it.each(['click', 'Enter', 'Escape'])('leaves an open confirmation open with %s', async (how) => {
    backend.answer('POST', '/api/access/recovery-code', () => json(200, { recoveryCode: 'X' }))
    await withAna()
    await askManage()
    goTo('Ajustes')
    click('Generar un código nuevo')
    pass(5)
    if (how === 'click') tap(document.body)
    else tapKey(how)
    await settle()
    expect(cover()).not.toBeInTheDocument()
    expect(dialogs()).toHaveLength(1)
    expect(inFront().getByRole('button', { name: 'Generar un código nuevo' })).toBeEnabled()
    expect(backend.writes).toEqual([])
  })

  it('leaves the list of names open', async () => {
    await withAna()
    click('Ana')
    expect(dialogs()).toHaveLength(1)
    pass(5)
    tap(document.body)
    expect(cover()).not.toBeInTheDocument()
    expect(dialogs()).toHaveLength(1)
  })

  it('ignores a key that is still held, until it is let go', async () => {
    await editing()
    pass(5)
    const down = () => fireEvent.keyDown(price(), { key: 'Escape', code: 'Escape' })
    down()
    expect(cover()).not.toBeInTheDocument()
    // Not every system marks these as repeated.
    down()
    down()
    expect(dialogs()).toHaveLength(1)
    fireEvent.keyUp(price(), { key: 'Escape', code: 'Escape' })
    down()
    expect(dialogs()).toHaveLength(0)
  })

  it('does not pass a digit on to the PIN pad', async () => {
    backend.protect('PATCH', '/api/employees/2', () => json(200, { id: 2, access: backend.access }))
    await withAna()
    await askManage()
    goTo('Empleados')
    fireEvent.click(row('Ana').getByRole('button', { name: /^Editar/ }))
    type(/^PIN nuevo/, '5555')
    type('Repita el PIN', '5555')
    click('Guardar cambios')
    await settle()
    const filled = () => document.querySelectorAll('[data-slot="pin-dot"][data-filled="true"]').length
    tapKey('1')
    expect(filled()).toBe(1)
    pass(5)
    tapKey('1')
    expect(cover()).not.toBeInTheDocument()
    expect(filled()).toBe(1)
    await press(MANAGER_PIN.slice(1))
    expect(dialogs()).toHaveLength(0)
  })
})
