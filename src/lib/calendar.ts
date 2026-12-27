/** Days are texts like `2026-12-20`, which also sort by date. They are reckoned
 *  in UTC, so the laptop's time zone and its clock changes can't move them. */
const DAY_MS = 24 * 60 * 60_000
const DAYS_IN_WEEK = 7

const toDate = (day: string) => new Date(`${day}T00:00:00Z`)
const toDay = (date: Date) => date.toISOString().slice(0, 10)

/** The day `n` days later, or earlier when it is negative. */
export const addDays = (day: string, n: number) => toDay(new Date(toDate(day).getTime() + n * DAY_MS))

/** The same date `n` months later, or the last one of a month that is shorter. */
export function addMonths(day: string, n: number): string {
  const date = toDate(day)
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth() + n]
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return toDay(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), last))))
}

/** The month of a day, from 0 to 11, its year, its date, and its place in a week
 *  that starts on Monday, from 0 to 6. */
export function partsOf(day: string) {
  const date = toDate(day)
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    date: date.getUTCDate(),
    weekday: (date.getUTCDay() + 6) % DAYS_IN_WEEK,
  }
}

/** The weeks of the month of a day, each from Monday to Sunday. The places of
 *  other months are empty. */
export function weeksOf(day: string): (string | undefined)[][] {
  const first = `${day.slice(0, 7)}-01`
  const start = addDays(first, -partsOf(first).weekday)
  const weeks = []
  for (let monday = start; monday < addMonths(first, 1); monday = addDays(monday, DAYS_IN_WEEK)) {
    weeks.push(Array.from({ length: DAYS_IN_WEEK }, (_, i) => inMonth(addDays(monday, i), first)))
  }
  return weeks
}

const inMonth = (day: string, first: string) => (day.slice(0, 7) === first.slice(0, 7) ? day : undefined)
