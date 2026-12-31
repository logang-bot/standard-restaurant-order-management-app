import { es } from '@/strings/es'
import { addDays, partsOf } from './calendar'
import { formatDay, formatShortDate, localDate } from './dates'
import { formatMoney } from './money'
import type { Amount, Days, Hour, Timeline } from './sales'

/** More than these, and their labels would touch. */
const MAX_LABELS = 12
const DAYS_IN_WEEK = 7
const HOURS_IN_DAY = 24

/** One bar of a chart, and what it says. */
export interface ChartBar {
  /** The same for the same day, month or hour. */
  key: string
  /** Below it. Empty if it has none. */
  label: string
  name: string
  amount: Amount
}

/** *mié 30 dic*, or *1 dic – 30 dic*. */
export function daysText({ from, to }: Days, now?: Date): string {
  if (from === to) return formatDay(from, now)
  return es.sales.days(formatShortDate(localDate(from), now), formatShortDate(localDate(to), now))
}

/** The bars by day or by month. */
export function timelineBars({ unit, bars }: Timeline, now?: Date): ChartBar[] {
  const labelOf = { day: bars.length > MAX_LABELS ? shortDay : dayInTwoLines, month: monthLabel }[unit]
  const nameOf = { day: daysText, month: monthName }[unit]
  return bars.map((bar, i) => ({
    key: bar.from,
    label: hasLabel(i, bars.length) ? labelOf(bar.from) : '',
    name: nameOf(bar, now),
    amount: bar,
  }))
}

const hasLabel = (i: number, count: number) => count <= MAX_LABELS || i % DAYS_IN_WEEK === 0

/** Without the year: the days in view say it. */
const shortDay = (day: string) => formatShortDate(localDate(day), localDate(day))

function dayInTwoLines(day: string): string {
  const { date, weekday } = partsOf(day)
  return `${es.dates.weekdays[weekday]!.slice(0, 3)}\n${date}`
}

const monthLabel = (day: string) => es.dates.months[partsOf(day).month]!

/** *enero 2026*, or the days of it that are in the period. */
function monthName(days: Days, now?: Date): string {
  const { month, year } = partsOf(days.from)
  return isWholeMonth(days) ? es.dates.monthOf(month, year) : daysText(days, now)
}

const isWholeMonth = ({ from, to }: Days) => partsOf(from).date === 1 && partsOf(addDays(to, 1)).date === 1

export const hourBars = (hours: Hour[]): ChartBar[] =>
  hours.map((hour) => ({
    key: String(hour.hour),
    label: String(hour.hour),
    name: es.sales.hourRange(hour.hour, (hour.hour + 1) % HOURS_IN_DAY),
    amount: hour,
  }))

/** *jue 24 dic · Bs 1.240,00 · 31 pedidos* */
export const barText = ({ name, amount }: ChartBar) => `${name} · ${amountText(amount)}`

export const amountText = ({ totalCentavos, orders }: Amount) =>
  `${formatMoney(totalCentavos)} · ${es.sales.orderCount(orders, formatCount(orders))}`

/** `1.210` */
export const formatCount = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.')

/** How much `part` is of `whole`: *75 %*, or *menos de 1 %*. */
export function shareText(part: number, whole: number): string {
  if (part > 0 && part * 100 < whole) return es.sales.underOnePercent
  return es.sales.percent(whole === 0 ? 0 : Math.round((part * 100) / whole))
}
