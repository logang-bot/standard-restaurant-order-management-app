import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { button, click, press, reduceMotion, settle } from '@/test/renderApp'
import { PIN_BAD_MS, PIN_OK_MS, PinPad, PinRefused } from './PinPad'

type OnPin = (pin: string) => Promise<(() => void) | void>
let onPin: ReturnType<typeof vi.fn<OnPin>>
let onCancel: ReturnType<typeof vi.fn<() => void>>
let opened: ReturnType<typeof vi.fn<() => void>>

beforeEach(() => {
  vi.useFakeTimers()
  opened = vi.fn<() => void>()
  onPin = vi.fn<OnPin>().mockResolvedValue(opened)
  onCancel = vi.fn<() => void>()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const show = (locked = false) =>
  render(<PinPad title="PIN" text="Texto" locked={locked} onPin={onPin} onCancel={onCancel} />)
const filled = () => document.querySelectorAll('[data-slot="pin-dot"][data-filled="true"]').length
const status = () => screen.getAllByRole('status').map((s) => s.textContent).join('')
const card = () => screen.getByRole('dialog')
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('PIN pad', () => {
  it('sends the fourth digit from the keys on screen', async () => {
    show()
    for (const digit of ['0', '0', '4']) click(digit)
    expect(filled()).toBe(3)
    expect(status()).toBe('3 de 4 dígitos')
    expect(onPin).not.toHaveBeenCalled()
    click('2')
    await settle()
    expect(onPin.mock.calls).toEqual([['0042']])
  })

  it('works from the keyboard, with Backspace', async () => {
    show()
    await press('129')
    await press('Backspace')
    expect(filled()).toBe(2)
    await press('34')
    expect(onPin.mock.calls).toEqual([['1234']])
  })

  it('works from the keyboard after a click outside took the focus away', async () => {
    show()
    act(() => (document.activeElement as HTMLElement).blur())
    expect(document.body).toHaveFocus()
    await press('1234')
    expect(onPin.mock.calls).toEqual([['1234']])
  })

  it('ignores other keys and shortcuts', async () => {
    show()
    await press('a', 'F1', 'Tab')
    fireEvent.keyDown(card(), { key: '1', ctrlKey: true })
    expect(filled()).toBe(0)
  })

  it('corrects with the key on screen', async () => {
    show()
    await press('12')
    click('Borrar')
    expect(filled()).toBe(1)
  })

  it('never has the digits in the page', async () => {
    show()
    const before = card().textContent
    await press('798')
    expect(card().textContent!.replace('3 de 4 dígitos', '')).toBe(before)
    expect(card().innerHTML).not.toContain('798')
  })

  it('says that the PIN is wrong, turns red for a moment, and takes the next digit at once', async () => {
    onPin.mockRejectedValue(new ApiError('pin_wrong', 403))
    show()
    await press('9999')
    expect(status()).toBe('PIN incorrecto. Intente de nuevo.')
    expect(card()).toHaveClass('bg-pin-wrong')
    expect(filled()).toBe(0)

    await wait(PIN_BAD_MS)
    expect(card()).not.toHaveClass('bg-pin-wrong')
    expect(status()).toBe('PIN incorrecto. Intente de nuevo.')

    await press('1')
    expect(filled()).toBe(1)
    expect(status()).toBe('1 de 4 dígitos')
    expect(opened).not.toHaveBeenCalled()
  })

  it.each([
    [new ApiError('pin_locked', 429), 'Demasiados intentos. Espere 30 segundos.'],
    [new ApiError('network', 0), 'No hay conexión con el servidor interno.'],
    [new PinRefused('No coinciden'), 'No coinciden'],
  ])('shows its own text for %s', async (error, text) => {
    onPin.mockRejectedValue(error)
    show()
    await press('9999')
    expect(status()).toBe(text)
  })

  it('ignores digits and closing while a PIN is checked', async () => {
    let answer: (enter: () => void) => void = () => {}
    onPin.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    await press('123456')
    expect(filled()).toBe(4)
    expect(button('Cancelar')).toBeDisabled()
    await press('Escape')
    expect(onCancel).not.toHaveBeenCalled()
    answer(opened)
    await settle()
    expect(onPin).toHaveBeenCalledTimes(1)
  })

  it('shows PIN correcto for less than a second before opening', async () => {
    show()
    await press('1111')
    expect(status()).toContain('PIN correcto')
    expect(card()).toHaveClass('bg-pin-right')
    expect(opened).not.toHaveBeenCalled()
    expect(PIN_OK_MS).toBeLessThan(1000)
    await wait(PIN_OK_MS)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('opens at once with reduced motion', async () => {
    reduceMotion()
    show()
    await press('1111')
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('starts again when another entry is needed', async () => {
    onPin.mockResolvedValue(undefined)
    show()
    await press('1111')
    expect(filled()).toBe(0)
    await press('2222')
    expect(onPin.mock.calls).toEqual([['1111'], ['2222']])
  })

  it('closes with Cancelar and Esc, or only with Cancelar over something locked', async () => {
    const { unmount } = show()
    await press('Escape')
    expect(onCancel).toHaveBeenCalledTimes(1)
    unmount()
    show(true)
    await press('Escape')
    expect(onCancel).toHaveBeenCalledTimes(1)
    click('Cancelar')
    expect(onCancel).toHaveBeenCalledTimes(2)
  })
})
