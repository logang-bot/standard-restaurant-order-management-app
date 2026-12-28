import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatDateTime, formatDay, formatDayInFull, formatRelative, formatShortDate, formatTime, localDate,
} from './dates'

const now = new Date(2026, 11, 20, 12, 0, 0) // 20 Dec 2026, 12:00 local time
const ago = (ms: number) => new Date(now.getTime() - ms)

describe('formatShortDate', () => {
  it('omits the current year', () => {
    expect(formatShortDate(new Date(2026, 11, 20), now)).toBe('20 dic')
  })
  it('adds another year', () => {
    expect(formatShortDate(new Date(2025, 11, 20), now)).toBe('20 dic 2025')
  })
  it('uses lowercase Spanish month abbreviations', () => {
    expect(formatShortDate(new Date(2026, 8, 3), now)).toBe('3 sep')
    expect(formatShortDate(new Date(2026, 0, 1), now)).toBe('1 ene')
  })
})

describe('localDate', () => {
  it('is that day on this laptop', () => {
    expect(localDate('2026-12-20')).toEqual(new Date(2026, 11, 20))
  })
})

describe('formatDateTime', () => {
  it('joins the short date and the time', () => {
    expect(formatDateTime(new Date(2026, 11, 18, 14, 30), now)).toBe('18 dic, 14:30')
    expect(formatDateTime(new Date(2025, 11, 18, 9, 5), now)).toBe('18 dic 2025, 09:05')
  })
})

describe('formatTime', () => {
  it('pads after midnight', () => {
    expect(formatTime(new Date(2026, 11, 21, 0, 30))).toBe('00:30')
  })
  it('uses 24-hour time', () => {
    expect(formatTime(new Date(2026, 11, 20, 12, 41))).toBe('12:41')
    expect(formatTime(new Date(2026, 11, 20, 21, 5))).toBe('21:05')
  })
})

describe('formatRelative', () => {
  it.each([
    ['40 seconds ago', 40_000, 'hace un momento'],
    ['3 minutes ago', 3 * 60_000, 'hace 3 min'],
    ['59 minutes ago', 59 * 60_000 + 59_000, 'hace 59 min'],
    ['5 hours ago', 5 * 3_600_000, 'hace 5 h'],
    ['23 hours ago', 23 * 3_600_000 + 59 * 60_000, 'hace 23 h'],
    ['30 hours ago', 30 * 3_600_000, '19 dic'],
    ['2 seconds in the future', -2_000, 'hace un momento'],
  ])('%s', (_label, ms, expected) => {
    expect(formatRelative(ago(ms), now)).toBe(expected)
  })
})

describe('days with their day of the week', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('are short, with the year only when it is another one', () => {
    expect(formatDay('2026-12-26', now)).toBe('sáb 26 dic')
    expect(formatDay('2027-01-02', now)).toBe('sáb 2 ene 2027')
    expect(formatDay('2026-12-30', now)).toBe('mié 30 dic')
  })

  it('are in full', () => {
    expect(formatDayInFull('2026-12-26')).toBe('sábado 26 de diciembre')
  })

  it.each([
    ['2026-12-21', 'lun', 'lunes'],
    ['2026-12-22', 'mar', 'martes'],
    ['2026-12-23', 'mié', 'miércoles'],
    ['2026-12-24', 'jue', 'jueves'],
    ['2026-12-25', 'vie', 'viernes'],
    ['2026-12-26', 'sáb', 'sábado'],
    ['2026-12-27', 'dom', 'domingo'],
  ])('%s is %s', (day, short, full) => {
    expect(formatDay(day, now)).toMatch(new RegExp(`^${short} `))
    expect(formatDayInFull(day)).toMatch(new RegExp(`^${full} `))
  })

  it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])('are the same in %s', (zone) => {
    vi.stubEnv('TZ', zone)
    expect(formatDay('2026-12-26', now)).toBe('sáb 26 dic')
    expect(formatDayInFull('2026-12-26')).toBe('sábado 26 de diciembre')
  })
})
