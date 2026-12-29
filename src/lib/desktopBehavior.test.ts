import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installDesktopBehavior } from './desktopBehavior'

let uninstall = () => {}
beforeEach(() => {
  document.body.innerHTML = '<h1>Pedidos</h1><input /><textarea></textarea>'
  uninstall = installDesktopBehavior({ allowReload: false })
})
afterEach(() => {
  uninstall()
  document.body.innerHTML = ''
})

/** Whether the browser's own action was prevented. */
function blocked(event: Event, selector = 'h1') {
  document.querySelector(selector)!.dispatchEvent(event)
  return event.defaultPrevented
}
const options = { bubbles: true, cancelable: true }
const key = (key: string, init: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { ...options, key, ...init })
const ctrl = (name: string, init: KeyboardEventInit = {}) => key(name, { ctrlKey: true, ...init })

describe('desktop behaviour', () => {
  it('opens the browser menu only in fields', () => {
    const menu = () => new MouseEvent('contextmenu', options)
    expect(blocked(menu())).toBe(true)
    expect(blocked(menu(), 'input')).toBe(false)
    expect(blocked(menu(), 'textarea')).toBe(false)
  })

  it.each([...'fgpsuojh+-=0_*', 'F', 'P'])('blocks Ctrl+%s, in fields too', (name) => {
    expect(blocked(ctrl(name))).toBe(true)
    expect(blocked(ctrl(name), 'input')).toBe(true)
    expect(blocked(key(name), 'input')).toBe(false)
  })

  it.each(['F3', 'F7'])('blocks %s', (name) => {
    expect(blocked(key(name))).toBe(true)
  })

  it.each([...'acvxz'])('keeps Ctrl+%s for editing', (name) => {
    expect(blocked(ctrl(name), 'input')).toBe(false)
  })

  it('leaves AltGr characters alone', () => {
    expect(blocked(ctrl('+', { altKey: true }), 'input')).toBe(false)
  })

  it('blocks zooming with Ctrl and the wheel, not scrolling', () => {
    expect(blocked(new WheelEvent('wheel', { ...options, ctrlKey: true }))).toBe(true)
    expect(blocked(new WheelEvent('wheel', options))).toBe(false)
  })

  it('blocks reloading only when it is not allowed', () => {
    const reloads = () => [key('F5'), key('F5', { shiftKey: true }), ctrl('r'), ctrl('R', { shiftKey: true })]
    expect(reloads().map((event) => blocked(event))).toEqual([true, true, true, true])
    uninstall()
    uninstall = installDesktopBehavior({ allowReload: true })
    expect(reloads().map((event) => blocked(event))).toEqual([false, false, false, false])
    expect(blocked(ctrl('f'))).toBe(true)
  })

  it('does not stop the event, so the app can use the key', () => {
    let seen = false
    const listener = () => (seen = true)
    document.body.addEventListener('keydown', listener)
    blocked(ctrl('f'))
    document.body.removeEventListener('keydown', listener)
    expect(seen).toBe(true)
  })
})

describe('what was used last', () => {
  const usingKeys = () => document.documentElement.hasAttribute('data-using-keys')

  it('is in the page, for the focus ring of the choices', () => {
    expect(usingKeys()).toBe(false)
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    expect(usingKeys()).toBe(true)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(usingKeys()).toBe(false)
  })
})
