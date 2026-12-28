import { addDays } from './calendar'

const DAY_MINUTES = 24 * 60

/** An hour and one more digit: `130` can be 1:30, or 13:00 without its last 0. */
const AMBIGUOUS = /^([01]\d|2[0-3])\d$/

/** What someone types as a time, as `20:00`: also `20.00`, `2000`, `830` and
 *  `20`. */
export function parseTime(text: string): string | undefined {
  const typed = text.trim()
  if (AMBIGUOUS.test(typed)) return undefined
  const [, hour, minute = '00'] = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(typed) ?? []
  if (!hour || Number(hour) > 23 || Number(minute) > 59) return undefined
  return `${hour.padStart(2, '0')}:${minute}`
}

/** The same while more can come. A `2` can still be anything from 20:00 on, and
 *  `20:3` and `203` are on their way to a time of that hour. */
export function parseTyping(text: string): string | undefined {
  const typed = text.trim()
  if (/^[0-2]$/.test(typed)) return undefined
  const [, hour] = /^(\d{1,2})[:.]\d?$/.exec(typed) ?? AMBIGUOUS.exec(typed) ?? []
  return parseTime(hour ?? typed)
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Minutes since the business day started, so 01:00 comes after 23:00. */
export const minuteOf = (time: string, dayStart: string) =>
  (minutes(time) - minutes(dayStart) + DAY_MINUTES) % DAY_MINUTES

/** The same for an end, where the start of the day is the end of it. */
export const endMinuteOf = (time: string, dayStart: string) => minuteOf(time, dayStart) || DAY_MINUTES

/** The date of the calendar of a time within a business day. */
export const calendarDay = (day: string, time: string, dayStart: string) => (time < dayStart ? addDays(day, 1) : day)

/** A moment as the clock on the wall says it, such as `2026-12-26T20:00`. */
export function wallClock(date: Date): string {
  const [month, day, hour, minute] = [date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]
    .map((part) => String(part).padStart(2, '0'))
  return `${date.getFullYear()}-${month}-${day}T${hour}:${minute}`
}
