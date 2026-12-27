import { describe, expect, it } from 'vitest'
import { formatDateTime, formatRelative, formatShortDate, formatTime, localDate } from './dates'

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
