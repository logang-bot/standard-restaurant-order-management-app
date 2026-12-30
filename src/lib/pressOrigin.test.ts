import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installPressOrigin, placeOf, pressedControl } from './pressOrigin'

let uninstall = () => {}
beforeEach(() => {
  document.body.innerHTML = '<h1>Pedidos</h1><button><span>Nueva reserva</span></button><input />'
  vi.useFakeTimers({ toFake: ['Date'] })
  uninstall = installPressOrigin()
})
afterEach(() => {
  uninstall()
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const find = (selector: string) => document.querySelector(selector)!
const press = (selector: string) => find(selector).dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
const key = (selector: string, name: string, init: KeyboardEventInit = {}) =>
  find(selector).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: name, ...init }))
const putAt = (selector: string, place: DOMRect) => vi.spyOn(find(selector), 'getBoundingClientRect').mockReturnValue(place)

describe('the control that was pressed', () => {
  it('is the one under the pointer, also when something inside it was pressed', () => {
    press('span')
    expect(pressedControl()?.element).toBe(find('button'))
  })

  it.each([
    ['Enter', {}],
    [' ', {}],
    ['ContextMenu', {}],
    ['F10', { shiftKey: true }],
  ])('is the one with the focus when %j is pressed', (name, init) => {
    key('button', name, init)
    expect(pressedControl()?.element).toBe(find('button'))
  })

  it.each(['a', 'Tab', 'Escape', 'F10'])('is not changed by %j', (name) => {
    key('button', name)
    expect(pressedControl()).toBeUndefined()
  })

  it('is none after a press anywhere else', () => {
    press('button')
    press('h1')
    expect(pressedControl()).toBeUndefined()
  })

  it('is none after Enter in a field', () => {
    press('button')
    key('input', 'Enter')
    expect(pressedControl()).toBeUndefined()
  })

  it('is forgotten after a second and a half', () => {
    press('button')
    vi.setSystemTime(Date.now() + 1500)
    expect(pressedControl()?.element).toBe(find('button'))
    vi.setSystemTime(Date.now() + 1)
    expect(pressedControl()).toBeUndefined()
  })
})

describe('its place', () => {
  it('is where it is now, if it moved', () => {
    putAt('button', new DOMRect(10, 20, 100, 40))
    press('button')
    putAt('button', new DOMRect(10, 220, 100, 40))
    expect(placeOf(pressedControl()!).top).toBe(220)
  })

  it('is the last one it had, if it is gone', () => {
    putAt('button', new DOMRect(10, 20, 100, 40))
    press('button')
    const control = pressedControl()!
    find('button').remove()
    expect(placeOf(control).top).toBe(20)
  })

  it('is the last one it had, if it is hidden', () => {
    putAt('button', new DOMRect(10, 20, 100, 40))
    press('button')
    putAt('button', new DOMRect(0, 0, 0, 0))
    expect(placeOf(pressedControl()!).top).toBe(20)
  })
})
