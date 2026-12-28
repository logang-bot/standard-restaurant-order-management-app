import { totalsOf, type Reservation, type ReservationDay, type Shift } from '@/lib/reservations'
import { es } from '@/strings/es'
import { ReservationTable, type RowOptions } from './ReservationTable'

/** "3 reservas · 12 personas · 1 sin número de personas". */
export function totalsText(reservations: Reservation[]): string {
  const text = es.reservations
  const { count, people, unknown } = totalsOf(reservations)
  return [text.count(count), text.people(people), ...(unknown > 0 ? [text.unknown(unknown)] : [])].join(' · ')
}

/** Lunch or dinner of a day: its hours, its totals and its reservations. One that
 *  is off still shows the ones it has. */
export function ShiftGroup({ shift, day, ...options }: { shift: Shift; day: ReservationDay } & Omit<RowOptions, 'today'>) {
  const text = es.reservations
  const { open, starts, ends } = day.hours[shift]
  const reservations = day.reservations.filter((reservation) => reservation.shift === shift)
  const isEmpty = reservations.length === 0
  const title = text.shifts[shift]
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-lg font-bold">{title}</h3>
        {(open || !isEmpty) && <p className="tabular-nums">{open ? text.span(starts, ends) : text.noMoreTaken}</p>}
        {!isEmpty && <p className="ml-auto text-muted-foreground">{totalsText(reservations)}</p>}
      </div>
      {isEmpty ? (
        <p className="rounded-lg border bg-card p-4 text-muted-foreground">{open ? text.shiftNone : text.shiftOff[shift]}</p>
      ) : (
        <ReservationTable label={title} reservations={reservations} today={day.today} {...options} />
      )}
    </section>
  )
}
