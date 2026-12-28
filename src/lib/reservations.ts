import { useCallback, useState } from 'react'
import { useAnswer } from './answer'
import { searchKey } from './text'
import { useSettled } from './useSettled'

/** Shapes of `/api/reservations` (see backend/src/reservations/). */
export type Shift = 'lunch' | 'dinner'
export type ReservationStatus = 'booked' | 'arrived' | 'no_show' | 'cancelled'

export const SHIFTS: Shift[] = ['lunch', 'dinner']

export interface ReservedTable {
  id: number
  name: string
  seats: number
}

export interface Reservation {
  id: number
  businessDay: string
  shift: Shift
  /** Local time, such as `2026-12-26T20:00`. */
  startsAt: string
  /** The hours of its day don't include it any more. */
  outsideHours: boolean
  customerName: string
  phone: string
  /** `null` when the customer didn't say how many. */
  people: number | null
  note: string
  tables: ReservedTable[]
  status: ReservationStatus
  version: number
  createdAt: string
  createdBy: { id: number; name: string }
}

export interface ShiftHours {
  open: boolean
  starts: string
  /** Not included. */
  ends: string
}
export type Hours = Record<Shift, ShiftHours>

export interface OwnHours {
  changedBy: { id: number; name: string }
  changedAt: string
}

export interface DayTable extends ReservedTable {
  /** The reservation that has it for each shift. */
  heldBy: Record<Shift, number | null>
}

export interface ReservationDay {
  businessDay: string
  /** The current business day. */
  today: string
  /** The last one that can be reserved. */
  lastDay: string
  /** When a business day starts: an earlier time is on the next date. */
  dayStart: string
  hours: Hours
  /** Who gave the day its own hours. `null` when it has the usual ones. */
  ownHours: OwnHours | null
  /** By time. */
  reservations: Reservation[]
  /** The ones that aren't hidden, in the manager's order. */
  tables: DayTable[]
}

export interface Found {
  reservations: Reservation[]
  /** There are more than those. */
  more: boolean
}

export const RESERVATIONS = '/api/reservations'

/** The tables and the employees have their names in them. */
const RELOAD_ON = ['reservations.changed', 'tables.changed', 'business_day.changed', 'access.changed']

/** How long the backend lets a status be undone. */
export const STATUS_UNDO_LIMIT_MS = 30_000

/** The reservations of a business day, kept current. Without one, today's: the
 *  backend says which day that is. Until another day loads, `data` is the last
 *  one. */
export const useReservationDay = (day?: string) =>
  useAnswer<ReservationDay>(day ? `${RESERVATIONS}?day=${day}` : RESERVATIONS, RELOAD_ON)

/** The ones of any day that match what is typed, kept current. */
export function useReservationSearch(query: string) {
  const text = searchKey(query) && query.trim()
  const [asked, setAsked] = useState('')
  if (!text && asked) setAsked('')
  useSettled(text, useCallback(() => setAsked(text), [text]))
  const path = asked && `${RESERVATIONS}/search?text=${encodeURIComponent(asked)}`
  const answer = useAnswer<Found>(path || undefined, RELOAD_ON)
  return { ...answer, asked, isCurrent: answer.shown === path }
}

/** Its tables are taken. */
export const holdsTables = ({ status }: Reservation) => status === 'booked' || status === 'arrived'

export const isClosed = ({ lunch, dinner }: Hours) => !lunch.open && !dinner.open

/** The date of the calendar and the time of a reservation. */
export const dateOf = ({ startsAt }: Reservation) => startsAt.slice(0, 10)
export const timeOf = ({ startsAt }: Reservation) => startsAt.slice(11)

/** How many are still valid, how many people they add up to, and how many don't
 *  say it. */
export function totalsOf(reservations: Reservation[]) {
  const valid = reservations.filter(holdsTables)
  return {
    count: valid.length,
    people: valid.reduce((sum, { people }) => sum + (people ?? 0), 0),
    unknown: valid.filter(({ people }) => people === null).length,
  }
}
