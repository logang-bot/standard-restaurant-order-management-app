import type { DiningTable } from '@/lib/diningTables'
import {
  holdsTables, type DayTable, type Found, type Hours, type OwnHours, type Reservation, type ReservationDay,
  type ReservationStatus, type Shift, type ShiftHours,
} from '@/lib/reservations'
import { searchKey } from '@/lib/text'

export const table = (id: number, name: string, changes: Partial<DiningTable> = {}): DiningTable => ({
  id,
  name,
  seats: 4,
  active: true,
  ...changes,
})

/** *Mesa 1* (1, of 4 seats), *Mesa 2* (2, of 8), *Mesa 9* (3), hidden, and
 *  *Terraza* (4, of 6). */
export const sampleTables = (): DiningTable[] => [
  table(1, 'Mesa 1'),
  table(2, 'Mesa 2', { seats: 8 }),
  table(3, 'Mesa 9', { active: false }),
  table(4, 'Terraza', { seats: 6 }),
]

type Times = readonly [string, string] | null

/** The usual ones, with other times for a shift, or `null` to turn it off. */
export function hours(changes: { lunch?: Times; dinner?: Times } = {}): Hours {
  const shift = (times: Times | undefined, [starts, ends]: [string, string]): ShiftHours =>
    times ? { open: true, starts: times[0], ends: times[1] } : { open: times === undefined, starts, ends }
  return { lunch: shift(changes.lunch, ['11:00', '16:00']), dinner: shift(changes.dinner, ['18:00', '23:00']) }
}

/** The visible ones of [`sampleTables`], with who holds them by ID. */
export const sampleDayTables = (held: Record<number, Partial<Record<Shift, number>>> = {}): DayTable[] =>
  sampleTables()
    .filter(({ active }) => active)
    .map(({ id, name, seats }) => ({ id, name, seats, heldBy: { lunch: null, dinner: null, ...held[id] } }))

export const TODAY = '2026-12-21'

/** *Carla*'s, for 6 tonight at 20:00 at *Terraza*, taken by *Ana*. */
export function reservation(id: number, changes: Partial<Reservation> = {}): Reservation {
  const businessDay = changes.businessDay ?? TODAY
  return {
    id,
    businessDay,
    shift: 'dinner',
    startsAt: `${businessDay}T20:00`,
    outsideHours: false,
    customerName: 'Carla',
    phone: '70712345',
    people: 6,
    note: '',
    tables: [{ id: 4, name: 'Terraza', seats: 6 }],
    status: 'booked',
    version: 1,
    createdAt: '2026-12-20T19:02:11.000Z',
    createdBy: { id: 2, name: 'Ana' },
    ...changes,
  }
}

export const dayOf = (businessDay: string, changes: Partial<ReservationDay> = {}): ReservationDay => ({
  businessDay,
  today: TODAY,
  lastDay: '2027-12-21',
  dayStart: '04:00',
  hours: hours(),
  ownHours: null,
  reservations: [],
  tables: sampleDayTables(),
  ...changes,
})

/** The reservations, the tables and the hours that the backend would have. It
 *  only keeps them: the rules are the backend's, and a test gives a refusal with
 *  `refuse`. */
export class FakeReservations {
  today = TODAY
  tables = sampleTables()
  all: Reservation[] = []
  usual = hours()
  own: Record<string, { hours: Hours; by: OwnHours }> = {}

  day(chosen: string): ReservationDay {
    const businessDay = chosen || this.today
    const reservations = this.all.filter((one) => one.businessDay === businessDay).sort(byTime)
    const own = this.own[businessDay]
    return dayOf(businessDay, {
      today: this.today,
      hours: own?.hours ?? this.usual,
      ownHours: own?.by ?? null,
      reservations,
      tables: this.dayTables(reservations),
    })
  }

  search(text: string): Found {
    const [key, digits] = [searchKey(text), text.replace(/\D/g, '')]
    const matches = ({ customerName, phone }: Reservation) =>
      searchKey(customerName).includes(key) || (digits !== '' && phone.replace(/\D/g, '').includes(digits))
    return { reservations: this.all.filter(matches).sort(byTime), more: false }
  }

  change(id: number, changes: Partial<Reservation>): Reservation {
    this.all = this.all.map((one) => (one.id === id ? { ...one, ...changes } : one))
    return this.all.find((one) => one.id === id)!
  }

  move(id: number, status: ReservationStatus): Reservation {
    return this.change(id, { status })
  }

  /** Saves what a form sent, as a new one or as a change to `id`. */
  save(sent: SentReservation, id?: number): Reservation {
    const { tableIds, day, time, customerName, phone, people, note } = sent
    const startsAt = `${day}T${time}`
    const tables = this.tables.filter((one) => tableIds.includes(one.id)).map(({ id, name, seats }) => ({ id, name, seats }))
    const shift: Shift = time < '17:00' ? 'lunch' : 'dinner'
    const saved = { businessDay: day, startsAt, shift, customerName, phone, people, note, tables }
    if (id !== undefined) return this.change(id, { ...saved, version: (sent.version ?? 0) + 1 })
    const taken = reservation(Math.max(0, ...this.all.map((one) => one.id)) + 1, saved)
    this.all = [...this.all, taken]
    return taken
  }

  private dayTables(reservations: Reservation[]): DayTable[] {
    const holder = (id: number, shift: Shift) =>
      reservations.find((one) => holdsTables(one) && one.shift === shift && one.tables.some((held) => held.id === id))?.id ?? null
    return this.tables
      .filter(({ active }) => active)
      .map(({ id, name, seats }) => ({ id, name, seats, heldBy: { lunch: holder(id, 'lunch'), dinner: holder(id, 'dinner') } }))
  }
}

export interface SentReservation {
  idempotencyKey?: string
  version?: number
  customerName: string
  phone: string
  day: string
  time: string
  people: number | null
  tableIds: number[]
  note: string
}

const byTime = (a: Reservation, b: Reservation) => a.startsAt.localeCompare(b.startsAt)
