import { es } from '@/strings/es'
import { partsOf } from './calendar'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** `2026-12-26` as a date of this laptop, whatever its time zone. */
export function localDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year!, month! - 1, date)
}

/** "20 dic", or "20 dic 2025" when the year differs from `now`'s. */
export function formatShortDate(date: Date, now: Date = new Date()): string {
  const base = `${date.getDate()} ${es.dates.months[date.getMonth()]}`
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`
}

/** A day to plan for: "sáb 26 dic", or "sáb 2 ene 2027" when the year differs
 *  from `now`'s. */
export function formatDay(day: string, now: Date = new Date()): string {
  const { year, month, date, weekday } = partsOf(day)
  const base = `${es.dates.weekdays[weekday]!.slice(0, 3)} ${date} ${es.dates.months[month]}`
  return year === now.getFullYear() ? base : `${base} ${year}`
}

/** "sábado 26 de diciembre". */
export function formatDayInFull(day: string): string {
  const { month, date, weekday } = partsOf(day)
  return es.dates.fullDay(es.dates.weekdays[weekday]!, date, month)
}

/** 24-hour time, e.g. "00:30", "12:41". */
export function formatTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/** "18 dic, 14:30". */
export function formatDateTime(date: Date, now: Date = new Date()): string {
  return `${formatShortDate(date, now)}, ${formatTime(date)}`
}

/** "hace un momento", "hace 3 min", "hace 5 h", or the short date from 24 h on. */
export function formatRelative(date: Date, now: Date = new Date()): string {
  const elapsed = now.getTime() - date.getTime()
  if (elapsed < MINUTE) return es.dates.justNow // includes small future skews
  if (elapsed < HOUR) return es.dates.minutesAgo(Math.floor(elapsed / MINUTE))
  if (elapsed < DAY) return es.dates.hoursAgo(Math.floor(elapsed / HOUR))
  return formatShortDate(date, now)
}
