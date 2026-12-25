import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchIdle } from './idle'

const MINUTE = 60_000
let onIdle: ReturnType<typeof vi.fn<() => void>>
let stop: () => void

beforeEach(() => {
  vi.useFakeTimers()
  onIdle = vi.fn<() => void>()
  stop = watchIdle(5 * MINUTE, onIdle)
})
afterEach(() => {
  stop()
  vi.useRealTimers()
})

describe('watchIdle', () => {
  it('fires once when the time is over', () => {
    vi.advanceTimersByTime(5 * MINUTE - 1000)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(20 * MINUTE)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it.each(['pointerdown', 'keydown', 'wheel', 'touchstart'])('starts again with %s', (type) => {
    vi.advanceTimersByTime(4 * MINUTE)
    window.dispatchEvent(new Event(type))
    vi.advanceTimersByTime(5 * MINUTE - 1000)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('does not count moving the mouse', () => {
    vi.advanceTimersByTime(4 * MINUTE)
    window.dispatchEvent(new Event('pointermove'))
    vi.advanceTimersByTime(MINUTE)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  // Asleep, the clock moves on and the timers don't.
  it.each(['pointerdown', 'keydown'])('fires before the first %s after sleeping, which does nothing else', (type) => {
    const reached = vi.fn()
    document.body.addEventListener(type, reached)
    vi.setSystemTime(Date.now() + 5 * MINUTE)
    const first = new Event(type, { bubbles: true, cancelable: true })
    document.body.dispatchEvent(first)
    expect(onIdle).toHaveBeenCalledTimes(1)
    expect(reached).not.toHaveBeenCalled()
    expect(first.defaultPrevented).toBe(true)

    document.body.dispatchEvent(new Event(type, { bubbles: true }))
    expect(reached).toHaveBeenCalledTimes(1)
    document.body.removeEventListener(type, reached)
  })

  it('counts from now when the clock is set back', () => {
    vi.setSystemTime(Date.now() - 60 * MINUTE)
    vi.advanceTimersByTime(5 * MINUTE - 1000)
    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('stops', () => {
    stop()
    vi.advanceTimersByTime(20 * MINUTE)
    expect(onIdle).not.toHaveBeenCalled()
  })
})
