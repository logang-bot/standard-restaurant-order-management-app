import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { addDays } from '@/lib/calendar'
import { hourBars, timelineBars, type ChartBar } from '@/lib/salesText'
import { amount } from '@/test/fakeSales'
import { ColumnChart } from './ColumnChart'

const NOW = new Date(2026, 11, 30)
const NBSP = '\u00a0'

/** From Monday 21 December, one bar for each total, in bolivianos. */
const days = (...totals: number[]): ChartBar[] =>
  timelineBars({
    unit: 'day',
    bars: totals.map((total, i) => {
      const day = addDays('2026-12-21', i)
      return { from: day, to: day, ...amount(total > 0 ? 30 + i : 0, total * 100) }
    }),
  }, NOW)
const WEEK = days(400, 0, 700, 1240, 900)

const chart = (bars: ChartBar[], period = 'week') => <ColumnChart title="Por día" unit="Día" period={period} bars={bars} />
const group = () => screen.getByRole('group', { name: 'Por día' })
const bars = () => within(group()).getAllByRole('button')
const chosen = () => bars().filter((bar) => bar.getAttribute('aria-current') === 'true').map((bar) => bar.getAttribute('aria-label'))
const said = () => document.querySelector('[data-chosen]')!.textContent
const heights = () => [...document.querySelectorAll<HTMLElement>('[data-bar]')].map((bar) => bar.style.height)
const labels = () => [...document.querySelectorAll('[data-label]')].map((label) => label.textContent)
const THURSDAY = `jue 24 dic · Bs${NBSP}1.240,00 · 33 pedidos`

describe('a chart', () => {
  it('starts with its highest bar, and says what it has', () => {
    render(chart(WEEK))
    expect(chosen()).toEqual([THURSDAY])
    expect(said()).toBe(THURSDAY)
    expect(document.querySelector('[data-highest]')).toHaveTextContent('Bs 1.240,00')
  })

  it('has a bar for each day, from zero', () => {
    render(chart(days(400, 0, 800)))
    expect(heights()).toEqual(['50%', '0%', '100%'])
    expect(bars().map((bar) => bar.getAttribute('aria-label'))).toEqual([
      `lun 21 dic · Bs${NBSP}400,00 · 30 pedidos`, `mar 22 dic · Bs${NBSP}0,00 · 0 pedidos`, `mié 23 dic · Bs${NBSP}800,00 · 32 pedidos`,
    ])
  })

  it('says what a bar has when the mouse points at it, and only that changes', () => {
    render(chart(WEEK))
    const before = heights()
    fireEvent.pointerEnter(bars()[1]!)
    expect(said()).toBe(`mar 22 dic · Bs${NBSP}0,00 · 0 pedidos`)
    expect([chosen(), heights()]).toEqual([[said()], before])
  })

  it('says it with a finger too', () => {
    render(chart(WEEK))
    fireEvent.click(bars()[0]!)
    expect(said()).toMatch(/^lun 21 dic/)
  })

  it('is one stop for Tab, and the arrows go from bar to bar', async () => {
    render(chart(WEEK))
    const user = userEvent.setup()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(bars()[3])
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(bars()[4])
    expect(said()).toMatch(/^vie 25 dic/)
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement, 'there are no more').toBe(bars()[4])
    await user.keyboard('{Home}{ArrowLeft}')
    expect(document.activeElement).toBe(bars()[0])
    await user.keyboard('{End}{ArrowLeft}')
    expect(document.activeElement).toBe(bars()[3])
    await user.tab()
    expect(group()).not.toContainElement(document.activeElement as HTMLElement)
  })

  it('is also a table with the same', () => {
    render(chart(WEEK))
    fireEvent.click(screen.getByRole('button', { name: 'Ver como tabla: Por día' }))
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    const rows = within(screen.getByRole('table', { name: 'Por día' })).getAllByRole('row')
    const cells = rows.map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells.slice(0, 3)).toEqual([
      ['Día', 'Pedidos', 'Vendido'], ['lun 21 dic', '30', `Bs${NBSP}400,00`], ['mar 22 dic', '0', `Bs${NBSP}0,00`],
    ])
    expect(cells).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Ver como gráfico: Por día' }))
    expect(bars()).toHaveLength(5)
  })
})

describe('when the figures change', () => {
  it('the chosen bar stays, with what it has now', () => {
    const { rerender } = render(chart(WEEK))
    fireEvent.click(bars()[0]!)
    rerender(chart(days(2000, 0, 700, 1240, 900)))
    expect(said()).toBe(`lun 21 dic · Bs${NBSP}2.000,00 · 30 pedidos`)
  })

  it('the highest one is chosen again if they are of other days', () => {
    const { rerender } = render(chart(WEEK))
    fireEvent.click(bars()[0]!)
    rerender(chart(WEEK, 'another week'))
    expect(said()).toBe(THURSDAY)
  })

  it('a chosen bar that is gone leaves its place to the highest one', () => {
    const { rerender } = render(chart(WEEK))
    fireEvent.click(bars()[4]!)
    act(() => rerender(chart(WEEK.slice(0, 4))))
    expect(said()).toBe(THURSDAY)
  })
})

describe('few and many bars', () => {
  it('one is as tall as the chart', () => {
    render(chart(days(5)))
    expect([heights(), labels()]).toEqual([['100%'], ['lun\n21']])
  })

  it('24 hours have all their labels', () => {
    render(chart(hourBars(Array.from({ length: 24 }, (_, i) => ({ hour: (i + 4) % 24, ...amount(1, 100 + i) })))))
    expect(labels().filter(Boolean)).toHaveLength(24)
    expect(labels().slice(-4)).toEqual(['0', '1', '2', '3'])
  })

  it('62 days have one label in seven, and each its button', () => {
    render(chart(days(...Array.from({ length: 62 }, (_, i) => i + 1))))
    expect(bars()).toHaveLength(62)
    expect(labels().filter(Boolean)).toHaveLength(9)
    expect(bars().filter((bar) => bar.tabIndex === 0)).toHaveLength(1)
  })
})
