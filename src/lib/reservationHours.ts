import { es } from '@/strings/es'
import { SHIFTS, type Hours, type Shift, type ShiftHours } from './reservations'
import { endMinuteOf, minuteOf, parseTime } from './timeOfDay'

export type HoursField = `${Shift}.${'starts' | 'ends'}`
export type HoursErrors = Partial<Record<HoursField, string>>

/** Whether a time is within the hours. The end isn't. */
export function includesTime({ open, starts, ends }: ShiftHours, time: string, dayStart: string): boolean {
  const minute = minuteOf(time, dayStart)
  return open && minute >= minuteOf(starts, dayStart) && minute < endMinuteOf(ends, dayStart)
}

/** The shift that a time belongs to. The backend decides it when it is saved. */
export const shiftAt = (time: string, hours: Hours, dayStart: string): Shift | undefined =>
  SHIFTS.find((shift) => includesTime(hours[shift], time, dayStart))

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** The hours and half hours of the clock within a shift, in the order of the
 *  business day. */
export const timesIn = (hours: ShiftHours, dayStart: string): string[] =>
  HALF_HOURS.filter((time) => includesTime(hours, time, dayStart)).sort(
    (one, other) => minuteOf(one, dayStart) - minuteOf(other, dayStart),
  )

/** What was typed as hours, before anyone checked it. */
export interface TypedHours {
  typed: Hours
  /** What a shift that is off goes back to if its times make no sense. */
  saved: Hours
  dayStart: string
}

/** The hours that were typed, or what is wrong with them. The backend checks the
 *  same (backend/src/reservations/hours.rs). */
export function checkHours({ typed, saved, dayStart }: TypedHours): { hours: Hours } | { errors: HoursErrors } {
  const read = (shift: Shift) => (typed[shift].open ? typed[shift] : keptOf(typed[shift], saved[shift], dayStart))
  const hours = { lunch: read('lunch'), dinner: read('dinner') }
  const errors = { ...errorsOf('lunch', hours.lunch, dayStart), ...errorsOf('dinner', hours.dinner, dayStart) }
  if (Object.keys(errors).length > 0) return { errors }
  const clean = { lunch: cleaned(hours.lunch), dinner: cleaned(hours.dinner) }
  if (overlap(clean, dayStart)) return { errors: { 'lunch.ends': es.reservations.hours.overlap } }
  return { hours: clean }
}

/** The times of a shift that is off, for when it is turned on again. */
function keptOf(typed: ShiftHours, saved: ShiftHours, dayStart: string): ShiftHours {
  const isRight = Object.keys(errorsOf('lunch', typed, dayStart)).length === 0
  return isRight ? typed : { ...saved, open: false }
}

function errorsOf(shift: Shift, { starts, ends }: ShiftHours, dayStart: string): HoursErrors {
  const [from, to] = [parseTime(starts), parseTime(ends)]
  const text = es.reservations.hours
  if (!from || !to) {
    return { ...(!from && { [`${shift}.starts`]: text.notATime }), ...(!to && { [`${shift}.ends`]: text.notATime }) }
  }
  if (endMinuteOf(to, dayStart) > minuteOf(from, dayStart)) return {}
  return { [`${shift}.ends`]: text.endsBefore(from, dayStart) }
}

const cleaned = ({ open, starts, ends }: ShiftHours): ShiftHours => ({
  open,
  starts: parseTime(starts)!,
  ends: parseTime(ends)!,
})

const overlap = ({ lunch, dinner }: Hours, dayStart: string) =>
  lunch.open && dinner.open && endMinuteOf(lunch.ends, dayStart) > minuteOf(dinner.starts, dayStart)
