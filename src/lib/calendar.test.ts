/// <reference types="node" />
import { afterEach, describe, expect, it } from 'vitest'
import { addDays, addMonths, partsOf, weeksOf } from './calendar'

const TZ = process.env.TZ
afterEach(() => {
  if (TZ === undefined) delete process.env.TZ
  else process.env.TZ = TZ
})

/** The dates of each week, with `·` for a place of another month. */
const dates = (day: string) => weeksOf(day).map((week) => week.map((d) => (d ? Number(d.slice(8)) : '·')).join(' '))

describe('addDays', () => {
  it.each([
    ['2026-12-20', 1, '2026-12-21'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2026-12-20', -7, '2026-12-13'],
  ])('%s %i is %s', (day, n, expected) => {
    expect(addDays(day, n)).toBe(expected)
  })
})

describe('addMonths', () => {
  it.each([
    ['2026-12-20', -1, '2026-11-20'],
    ['2026-12-20', 1, '2027-01-20'],
    ['2027-01-31', -1, '2026-12-31'],
    ['2026-03-31', -1, '2026-02-28'],
    ['2028-01-31', 1, '2028-02-29'],
  ])('%s %i is %s', (day, n, expected) => {
    expect(addMonths(day, n)).toBe(expected)
  })
})

describe('weeksOf', () => {
  it('starts on Monday in a month that does', () => {
    expect(partsOf('2026-06-01').weekday).toBe(0)
    expect(dates('2026-06-17')).toEqual([
      '1 2 3 4 5 6 7', '8 9 10 11 12 13 14', '15 16 17 18 19 20 21', '22 23 24 25 26 27 28', '29 30 · · · · ·',
    ])
  })

  it('has a single day in the first week of a month that starts on Sunday', () => {
    expect(partsOf('2026-11-01').weekday).toBe(6)
    expect(dates('2026-11-30')).toEqual([
      '· · · · · · 1', '2 3 4 5 6 7 8', '9 10 11 12 13 14 15', '16 17 18 19 20 21 22', '23 24 25 26 27 28 29',
      '30 · · · · · ·',
    ])
  })

  it('has the 29th of February only in a leap year', () => {
    expect(weeksOf('2028-02-10').flat().filter(Boolean)).toHaveLength(29)
    expect(dates('2027-02-10')).toHaveLength(4)
  })
})

it.each(['America/La_Paz', 'Pacific/Kiritimati', 'America/Santiago', 'UTC'])('is the same in %s', (zone) => {
  process.env.TZ = zone
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-04-04', 1)).toBe('2026-04-05')
  expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
  expect(partsOf('2026-12-20')).toEqual({ year: 2026, month: 11, date: 20, weekday: 6 })
  expect(dates('2026-12-20')[0]).toBe('· 1 2 3 4 5 6')
})
