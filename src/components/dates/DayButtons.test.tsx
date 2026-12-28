import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DayButtons } from './DayButtons'

const TODAY = '2026-12-20'
const LAST = '2027-12-20'
const onGo = vi.fn()
beforeEach(() => onGo.mockReset())

const show = (goingTo: string, last = LAST) =>
  render(<DayButtons day={goingTo} goingTo={goingTo} today={TODAY} last={last} onGo={onGo} />)
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('DayButtons', () => {
  it('goes a day forward from today, and back', () => {
    show(TODAY)
    fireEvent.click(button('Día siguiente'))
    fireEvent.click(button('Día anterior'))
    expect(onGo.mock.calls).toEqual([['2026-12-21'], ['2026-12-19']])
    expect(button('Hoy')).toBeDisabled()
  })

  it.each(['2026-12-19', '2026-12-21'])('goes back to today from %s', (day) => {
    show(day)
    fireEvent.click(button('Hoy'))
    expect(onGo.mock.calls).toEqual([[TODAY]])
  })

  it('stops at the last day', () => {
    show(LAST)
    expect(button('Día siguiente')).toBeDisabled()
    expect(button('Hoy')).toBeEnabled()
  })

  it('stops at today when that is the last one', () => {
    show(TODAY, TODAY)
    expect(button('Día siguiente')).toBeDisabled()
    expect(button('Hoy')).toBeDisabled()
  })
})
