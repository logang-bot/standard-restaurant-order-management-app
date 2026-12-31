import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Choice, Days } from '@/lib/sales'
import { SALES_TODAY } from '@/test/fakeSales'
import { onSalesDay, period } from '@/test/salesScreen'
import { PeriodPicker } from './PeriodPicker'

const onChoose = vi.fn<(choice: Choice) => void>()
beforeEach(() => {
  onSalesDay()
  onChoose.mockReset()
})
afterEach(() => vi.useRealTimers())

const DECEMBER = { from: '2026-12-01', to: SALES_TODAY }
const user = () => userEvent.setup()

/** The picker with a range that changes as it is chosen, as on the screen. */
function Picker({ first, shown }: { first: Choice; shown?: Days }) {
  const [choice, setChoice] = useState(first)
  const inView = typeof choice === 'string' ? shown : choice
  return (
    <PeriodPicker
      choice={choice}
      shown={inView && { ...inView, today: SALES_TODAY }}
      takesFocus={false}
      onChoose={(next) => {
        onChoose(next)
        setChoice(next)
      }}
    />
  )
}

async function pick(end: 'Desde' | 'Hasta', day: string) {
  await user().click(screen.getByRole('button', { name: new RegExp(`^${end}`) }))
  await user().click(within(screen.getByRole('grid')).getByRole('button', { name: day }))
  await act(() => new Promise((resolve) => setTimeout(resolve)))
}
const range = () => screen.getAllByRole('button', { name: /^(Desde|Hasta)/ }).map((button) => button.getAttribute('aria-label'))

describe('PeriodPicker', () => {
  it('offers the six, with the chosen one marked', () => {
    render(<Picker first="today" shown={DECEMBER} />)
    expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')!.textContent)).toEqual([
      'Hoy', 'Ayer', 'Esta semana', 'Este mes', 'Mes pasado', 'Otras fechas',
    ])
    expect(period('Hoy')).toBeChecked()
    expect(screen.queryByRole('button', { name: /^Desde/ })).not.toBeInTheDocument()
  })

  it.each([
    ['Ayer', 'yesterday'],
    ['Esta semana', 'this_week'],
    ['Este mes', 'this_month'],
    ['Mes pasado', 'last_month'],
    ['Otras fechas', DECEMBER],
  ])('chooses %s with the mouse', async (name, expected) => {
    render(<Picker first="today" shown={DECEMBER} />)
    await user().click(period(name))
    expect(onChoose.mock.calls).toEqual([[expected]])
    expect(period(name)).toBeChecked()
  })

  it('goes through them with the arrows, as one stop for Tab', async () => {
    render(<Picker first="today" shown={DECEMBER} />)
    const keyboard = user()
    await keyboard.tab()
    expect(period('Hoy')).toHaveFocus()
    await keyboard.keyboard('{ArrowRight}{ArrowRight}')
    expect(onChoose.mock.calls).toEqual([['yesterday'], ['this_week']])
    await keyboard.tab()
    expect(document.body).toHaveFocus()
  })

  it('does not offer other dates until it knows which ones are in view', async () => {
    render(<Picker first="today" />)
    expect(period('Otras fechas')).toBeDisabled()
    await user().click(period('Ayer'))
    expect(onChoose).toHaveBeenCalledWith('yesterday')
  })
})

describe('Otras fechas', () => {
  it('starts from the days in view', async () => {
    render(<Picker first="this_month" shown={DECEMBER} />)
    await user().click(period('Otras fechas'))
    expect(range()).toEqual(['Desde: 1 dic', 'Hasta: 30 dic'])
    await pick('Desde', 'sábado 5 de diciembre')
    expect(onChoose).toHaveBeenLastCalledWith({ from: '2026-12-05', to: SALES_TODAY })
    expect(range()).toEqual(['Desde: 5 dic', 'Hasta: 30 dic'])
  })

  it('moves Hasta when Desde goes after it', async () => {
    render(<Picker first={{ from: '2026-12-01', to: '2026-12-10' }} />)
    await pick('Desde', 'domingo 20 de diciembre')
    expect(onChoose).toHaveBeenLastCalledWith({ from: '2026-12-20', to: '2026-12-20' })
  })

  it('moves Desde when Hasta goes before it', async () => {
    render(<Picker first={{ from: '2026-12-10', to: '2026-12-20' }} />)
    await pick('Hasta', 'sábado 5 de diciembre')
    expect(onChoose).toHaveBeenLastCalledWith({ from: '2026-12-05', to: '2026-12-05' })
  })

  it.each(['Desde', 'Hasta'])('does not offer a day after today in %s', async (end) => {
    render(<Picker first={DECEMBER} />)
    await user().click(screen.getByRole('button', { name: new RegExp(`^${end}`) }))
    const days = within(screen.getByRole('grid'))
    expect(days.getByRole('button', { name: 'miércoles 30 de diciembre' })).toBeEnabled()
    expect(days.getByRole('button', { name: 'jueves 31 de diciembre' })).toBeDisabled()
  })
})
