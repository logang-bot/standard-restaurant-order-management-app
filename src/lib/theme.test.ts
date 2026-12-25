import { afterEach, describe, expect, it, vi } from 'vitest'
import { applySavedTheme, currentTheme, setTheme } from './theme'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.className = ''
})

describe('theme', () => {
  it('is light until someone switches', () => {
    applySavedTheme()
    expect(currentTheme()).toBe('light')
  })

  it.each(['dark', 'light'] as const)('remembers %s for the next start', (theme) => {
    setTheme(theme)
    expect(currentTheme()).toBe(theme)
    document.documentElement.className = theme === 'dark' ? '' : 'dark'
    applySavedTheme()
    expect(currentTheme()).toBe(theme)
  })

  it('is light when the remembered value is not valid', () => {
    localStorage.setItem('pedidos.theme', 'sepia')
    applySavedTheme()
    expect(currentTheme()).toBe('light')
  })

  it('still switches when storage fails, and starts in light', () => {
    const fail = () => {
      throw new Error('no storage')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail)
    setTheme('dark')
    expect(currentTheme()).toBe('dark')
    applySavedTheme()
    expect(currentTheme()).toBe('light')
  })
})
