import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DayPicker } from './DayPicker'

const onPick = vi.fn()
beforeEach(() => onPick.mockReset())

const later = () => act(() => new Promise((resolve) => setTimeout(resolve)))
const trigger = () => screen.getByRole('button', { name: /^Elegir el día/ })
const calendar = () => screen.queryByRole('dialog', { name: 'Calendario' })
const grid = () => within(screen.getByRole('grid'))
const day = (name: string) => grid().getByRole('button', { name })
const keys = (text: string) => userEvent.setup().keyboard(text)

/** Opens the calendar on the 15th, a Tuesday, when today is Sunday the 20th and
 *  nothing later can be chosen. */
async function open(props: Partial<React.ComponentProps<typeof DayPicker>> = {}) {
  render(<DayPicker day="2026-12-15" today="2026-12-20" last="2026-12-20" onPick={onPick} {...props} />)
  await userEvent.setup().click(trigger())
  await later()
}

describe('DayPicker', () => {
  it('shows the month in Spanish, from Monday, with the chosen day in focus', async () => {
    await open()
    expect(screen.getByRole('grid')).toHaveAccessibleName('diciembre 2026')
    expect(grid().getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'])
    expect(grid().getAllByRole('columnheader').map((th) => th.getAttribute('abbr'))).toEqual([
      'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo',
    ])
    expect(day('martes 15 de diciembre')).toHaveFocus()
    expect(day('martes 15 de diciembre').closest('td')).toHaveAttribute('aria-selected', 'true')
    expect(day('domingo 20 de diciembre')).toHaveAttribute('aria-current', 'date')
  })

  it('picks a day with the mouse, closes and gives the focus back', async () => {
    await open()
    await userEvent.setup().click(day('sábado 5 de diciembre'))
    await later()
    expect(onPick.mock.calls).toEqual([['2026-12-05']])
    expect(calendar()).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('goes to the month before and back', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }))
    expect(screen.getByRole('grid')).toHaveAccessibleName('noviembre 2026')
    expect(day('domingo 1 de noviembre')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(screen.getByRole('grid')).toHaveAccessibleName('diciembre 2026')
  })

  it('does not offer a later day or month', async () => {
    await open()
    expect(day('domingo 20 de diciembre')).toBeEnabled()
    expect(day('lunes 21 de diciembre')).toBeDisabled()
    expect(day('jueves 31 de diciembre')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  })

  it.each([
    ['{ArrowLeft}', 'lunes 14 de diciembre'],
    ['{ArrowRight}', 'miércoles 16 de diciembre'],
    ['{ArrowUp}{ArrowUp}{ArrowUp}', 'martes 24 de noviembre'],
    ['{PageUp}', 'domingo 15 de noviembre'],
    ['{PageUp}{PageDown}', 'martes 15 de diciembre'],
    ['{ArrowDown}', 'domingo 20 de diciembre'],
    ['{PageDown}', 'domingo 20 de diciembre'],
  ])('%s takes the focus to %s, never past today', async (typed, expected) => {
    await open()
    await keys(typed)
    expect(day(expected)).toHaveFocus()
    expect(grid().getAllByRole('button').filter((button) => button.tabIndex === 0)).toEqual([day(expected)])
  })

  it('picks the day in focus with Enter', async () => {
    await open()
    await keys('{ArrowUp}{ArrowLeft}{Enter}')
    expect(onPick.mock.calls).toEqual([['2026-12-07']])
  })

  it('keeps the focus on the button of the month', async () => {
    await open()
    screen.getByRole('button', { name: 'Mes anterior' }).focus()
    await keys('{Enter}{Enter}')
    expect(screen.getByRole('grid')).toHaveAccessibleName('octubre 2026')
    expect(screen.getByRole('button', { name: 'Mes anterior' })).toHaveFocus()
  })

  it('closes with Esc without picking, and opens on the chosen day again', async () => {
    await open()
    await keys('{PageUp}{Escape}')
    await later()
    expect(calendar()).not.toBeInTheDocument()
    expect(onPick).not.toHaveBeenCalled()
    expect(trigger()).toHaveFocus()
    await keys('{Enter}')
    await later()
    expect(day('martes 15 de diciembre')).toHaveFocus()
  })
})

describe('DayPicker with later days', () => {
  const later = { last: '2027-01-12' }

  it('offers them up to the last one, and today is still marked', async () => {
    await open(later)
    expect(day('lunes 21 de diciembre')).toBeEnabled()
    expect(day('domingo 20 de diciembre')).toHaveAttribute('aria-current', 'date')
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    expect(screen.getByRole('grid')).toHaveAccessibleName('enero 2027')
    expect(day('martes 12 de enero')).toBeEnabled()
    expect(day('miércoles 13 de enero')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  })

  it('picks one with the mouse', async () => {
    await open(later)
    fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }))
    await userEvent.setup().click(day('viernes 8 de enero'))
    expect(onPick.mock.calls).toEqual([['2027-01-08']])
  })

  it.each([
    ['{ArrowDown}{ArrowDown}', 'martes 29 de diciembre'],
    ['{PageDown}', 'martes 12 de enero'],
    ['{PageDown}{ArrowRight}', 'martes 12 de enero'],
    ['{PageUp}', 'domingo 15 de noviembre'],
  ])('%s takes the focus to %s, never past the last one', async (typed, expected) => {
    await open(later)
    await keys(typed)
    expect(day(expected)).toHaveFocus()
  })

  it('picks the last one with the keyboard', async () => {
    await open(later)
    await keys('{PageDown}{Enter}')
    expect(onPick.mock.calls).toEqual([['2027-01-12']])
  })
})
