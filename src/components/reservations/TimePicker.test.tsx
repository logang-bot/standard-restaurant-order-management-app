import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hours } from '@/test/fakeReservations'
import { TimePicker } from './TimePicker'

const onPick = vi.fn()
beforeEach(() => onPick.mockReset())

const later = () => act(() => new Promise((resolve) => setTimeout(resolve)))
const trigger = () => screen.getByRole('button', { name: 'Elegir la hora' })
const list = () => screen.queryByRole('dialog', { name: 'Lista de horas' })
const time = (name: string) => screen.getByRole('button', { name })
const keys = (text: string) => userEvent.setup().keyboard(text)

const shifts = () => within(list()!).getAllByRole('group').map((group) => group.getAttribute('aria-label'))
const timesOf = (shift: string) =>
  within(screen.getByRole('group', { name: shift })).getAllByRole('button').map((button) => button.textContent)
const chosen = () => within(list()!).queryAllByRole('button', { pressed: true }).map((button) => button.textContent)

/** Lunch from 11:00 to 16:00 and dinner from 18:00 to 23:00, on a day that
 *  starts at 04:00. */
const USUAL = { hours: hours(), dayStart: '04:00' }

async function open(props: Partial<React.ComponentProps<typeof TimePicker>> = {}) {
  render(<TimePicker day={USUAL} time={undefined} onPick={onPick} {...props} />)
  await userEvent.setup().click(trigger())
  await later()
}

describe('TimePicker', () => {
  it('has the times of lunch and of dinner', async () => {
    await open()
    expect(shifts()).toEqual(['Almuerzo', 'Cena'])
    expect(timesOf('Almuerzo')).toEqual([
      '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
    ])
    expect(timesOf('Cena')).toEqual(['18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00', '22:30'])
  })

  it('leaves out a shift that is off', async () => {
    await open({ day: { ...USUAL, hours: hours({ dinner: null }) } })
    expect(shifts()).toEqual(['Almuerzo'])
  })

  it('picks a time with the mouse, closes and gives the focus back', async () => {
    await open()
    await userEvent.setup().click(time('20:00'))
    await later()
    expect(onPick.mock.calls).toEqual([['20:00']])
    expect(list()).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('shows the time of the field as chosen, with the focus', async () => {
    await open({ time: '20:30' })
    expect(chosen()).toEqual(['20:30'])
    expect(time('20:30')).toHaveFocus()
  })

  it.each([undefined, '20:15', '08:00'])('has none chosen for %s, and the focus on the first', async (typed) => {
    await open({ time: typed })
    expect(chosen()).toEqual([])
    expect(time('11:00')).toHaveFocus()
  })

  it.each([
    ['{ArrowRight}', '14:30'],
    ['{ArrowLeft}', '13:30'],
    ['{ArrowDown}', '15:00'],
    ['{ArrowUp}', '13:00'],
    ['{ArrowDown}{ArrowDown}', '18:00'],
    ['{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}', '11:00'],
    ['{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}', '22:30'],
  ])('%s takes the focus from 14:00 to %s, never out of the list', async (typed, expected) => {
    await open({ time: '14:00' })
    await keys(typed)
    expect(time(expected)).toHaveFocus()
    expect(within(list()!).getAllByRole('button').filter((button) => button.tabIndex === 0)).toEqual([time(expected)])
  })

  it('picks the time in focus with Enter', async () => {
    await open({ time: '20:00' })
    await keys('{ArrowDown}{Enter}')
    expect(onPick.mock.calls).toEqual([['21:00']])
  })

  it('closes with Esc without picking, and opens on the chosen time again', async () => {
    await open({ time: '20:00' })
    await keys('{ArrowDown}{Escape}')
    await later()
    expect(list()).not.toBeInTheDocument()
    expect(onPick).not.toHaveBeenCalled()
    expect(trigger()).toHaveFocus()
    await keys('{Enter}')
    await later()
    expect(time('20:00')).toHaveFocus()
  })

  it.each([
    ['before the day has loaded', undefined],
    ['on a closed day', { ...USUAL, hours: hours({ lunch: null, dinner: null }) }],
  ])('is disabled %s', (_, day) => {
    render(<TimePicker day={day} time={undefined} onPick={onPick} />)
    expect(trigger()).toBeDisabled()
  })

  it('closes when another window closes the day', async () => {
    const { rerender } = render(<TimePicker day={USUAL} time={undefined} onPick={onPick} />)
    await userEvent.setup().click(trigger())
    await later()
    expect(list()).toBeInTheDocument()
    rerender(<TimePicker day={{ ...USUAL, hours: hours({ lunch: null, dinner: null }) }} time={undefined} onPick={onPick} />)
    await later()
    expect(list()).not.toBeInTheDocument()
  })
})
