import { describe, expect, it } from 'vitest'
import { amount } from '@/test/fakeSales'
import { addDays } from './calendar'
import type { Timeline } from './sales'
import { amountText, barText, daysText, formatCount, hourBars, shareText, timelineBars } from './salesText'

const NOW = new Date(2026, 11, 30)
const NBSP = '\u00a0'

/** That many days from the 1st of July, or whatever the bars are. */
const days = (count: number): Timeline => ({
  unit: 'day',
  bars: Array.from({ length: count }, (_, i) => {
    const day = addDays('2026-07-01', i)
    return { from: day, to: day, ...amount(1, 1000) }
  }),
})
const months = (...spans: [string, string][]): Timeline => ({
  unit: 'month',
  bars: spans.map(([from, to]) => ({ from, to, ...amount(1, 1000) })),
})
const names = (timeline: Timeline) => timelineBars(timeline, NOW).map((bar) => bar.name)
const labels = (timeline: Timeline) => timelineBars(timeline, NOW).map((bar) => bar.label)

describe('the days in view', () => {
  it.each([
    ['2026-12-30', '2026-12-30', 'mié 30 dic'],
    ['2026-12-01', '2026-12-30', '1 dic – 30 dic'],
    ['2026-11-28', '2026-12-04', '28 nov – 4 dic'],
    ['2025-12-31', '2025-12-31', 'mié 31 dic 2025'],
    ['2025-12-29', '2026-01-04', '29 dic 2025 – 4 ene'],
  ])('from %s to %s are %s', (from, to, expected) => {
    expect(daysText({ from, to }, NOW)).toBe(expected)
  })
})

describe('the bars of a timeline', () => {
  it('say each day, in two lines while there are 12 or less', () => {
    expect(names(days(2))).toEqual(['mié 1 jul', 'jue 2 jul'])
    expect(labels(days(12)).slice(0, 2)).toEqual(['mié\n1', 'jue\n2'])
    expect(labels(days(12)).every(Boolean)).toBe(true)
  })

  it('have one label in seven from 13 on', () => {
    const shown = labels(days(62)).flatMap((label, i) => (label ? [[i, label]] : []))
    expect(shown).toEqual([
      [0, '1 jul'], [7, '8 jul'], [14, '15 jul'], [21, '22 jul'], [28, '29 jul'], [35, '5 ago'], [42, '12 ago'], [49, '19 ago'], [56, '26 ago'],
    ])
    expect(labels(days(13)).filter(Boolean)).toEqual(['1 jul', '8 jul'])
  })

  it('say a whole month by its name, and part of one by its days', () => {
    const cut = months(['2026-01-15', '2026-01-31'], ['2026-02-01', '2026-02-28'], ['2026-12-01', '2026-12-30'], ['2026-06-01', '2026-06-01'])
    expect(names(cut)).toEqual(['15 ene – 31 ene', 'febrero 2026', '1 dic – 30 dic', 'lun 1 jun'])
    expect(labels(cut)).toEqual(['ene', 'feb', 'dic', 'jun'])
  })

  it('say the year of another one', () => {
    expect(names(months(['2025-12-01', '2025-12-31'], ['2025-11-20', '2025-11-30']))).toEqual(['diciembre 2025', '20 nov 2025 – 30 nov 2025'])
  })
})

describe('the bars of the hours', () => {
  it('all have their label, and say when they end', () => {
    const bars = hourBars([{ hour: 9, ...amount(1, 100) }, { hour: 23, ...amount(0, 0) }, { hour: 0, ...amount(2, 500) }])
    expect(bars.map((bar) => bar.label)).toEqual(['9', '23', '0'])
    expect(bars.map((bar) => bar.name)).toEqual(['de 9:00 a 10:00', 'de 23:00 a 0:00', 'de 0:00 a 1:00'])
  })
})

describe('amounts and counts', () => {
  it('go together in what a bar says', () => {
    const [bar] = timelineBars({ unit: 'day', bars: [{ from: '2026-12-24', to: '2026-12-24', ...amount(31, 124_000) }] }, NOW)
    expect(barText(bar!)).toBe(`jue 24 dic · Bs${NBSP}1.240,00 · 31 pedidos`)
    expect(amountText(amount(1, 500))).toBe(`Bs${NBSP}5,00 · 1 pedido`)
    expect(amountText(amount(1210, 0))).toBe(`Bs${NBSP}0,00 · 1.210 pedidos`)
  })

  it.each([[0, '0'], [999, '999'], [1000, '1.000'], [1_234_567, '1.234.567']])('%i is written %s', (n, expected) => {
    expect(formatCount(n)).toBe(expected)
  })

  it.each([
    [7500, 10_000, '75'],
    [10_000, 10_000, '100'],
    [100, 10_000, '1'],
    [0, 10_000, '0'],
    [0, 0, '0'],
  ])('%i of %i is %s %%', (part, whole, expected) => {
    expect(shareText(part, whole)).toBe(`${expected}${NBSP}%`)
  })

  it('a very small share is not nothing', () => {
    expect(shareText(40, 10_000)).toBe(`menos de 1${NBSP}%`)
    expect(shareText(99, 10_000)).toBe(`menos de 1${NBSP}%`)
  })
})
