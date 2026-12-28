import { Tag } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { StatusBadge } from '@/components/orders/StatusBadge'
import { formatDay } from '@/lib/dates'
import type { OrderStatus } from '@/lib/orders'
import { dateOf, holdsTables, timeOf, type Reservation, type ReservationStatus } from '@/lib/reservations'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { ReservationActions, type RowActions } from './ReservationActions'

/** For bringing a reservation into view. */
export const RESERVATION_ROW = 'reservation'

/** The **⋯** of a reservation, while its row has one. */
export const moreButtonOf = ({ id }: Reservation) =>
  document.querySelector<HTMLElement>(`#${RESERVATION_ROW}-${id} [aria-haspopup="menu"]`)

/** Colours that already mean the same. */
const BADGE: Record<ReservationStatus, OrderStatus> = {
  booked: 'new',
  arrived: 'ready',
  no_show: 'delivered',
  cancelled: 'cancelled',
}

const TOP = cn(CELL, 'align-top')
/** In a narrow window it is below the customer instead. */
const WIDE_ONLY = 'max-lg:hidden'

const peopleOf = ({ people }: Reservation) => (people === null ? es.reservations.peopleUnknown : es.reservations.people(people))
const tablesOf = ({ tables }: Reservation) => tables.map(({ name }) => name).join(', ')

export interface RowOptions {
  /** The business day. */
  today: string
  /** The one that was just saved. */
  highlighted: number | undefined
  actions: RowActions
}

/** Reservations as rows, under the heading that `label` says. */
export function ReservationTable({
  label,
  reservations,
  withDay = false,
  ...options
}: RowOptions & {
  label: string
  reservations: Reservation[]
  /** They are of several days. */
  withDay?: boolean
}) {
  const text = es.reservations
  return (
    <table className={cn(TABLE, 'table-fixed')} aria-label={label}>
      <thead>
        <tr>
          <th className={cn(HEAD, withDay ? 'w-40 max-lg:w-30' : 'w-34 max-lg:w-22')}>{withDay ? text.day : text.time}</th>
          <th className={HEAD}>{text.customer}</th>
          <th className={cn(HEAD, WIDE_ONLY, 'w-26')}>{text.peopleHead}</th>
          <th className={cn(HEAD, WIDE_ONLY, 'w-40')}>{text.tables}</th>
          <th className={cn(HEAD, 'w-41 max-lg:w-39')}>{text.statusHead}</th>
          <th className={cn(HEAD, 'w-59 max-lg:w-51')}>
            <span className="sr-only">{es.items.actions}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {reservations.map((reservation) => (
          <ReservationRow key={reservation.id} reservation={reservation} withDay={withDay} {...options} />
        ))}
      </tbody>
    </table>
  )
}

function ReservationRow({
  reservation,
  withDay,
  today,
  highlighted,
  actions,
}: RowOptions & { reservation: Reservation; withDay: boolean }) {
  const { id, customerName, phone, note, people, status, outsideHours, createdBy } = reservation
  const text = es.reservations
  return (
    <tr
      id={`${RESERVATION_ROW}-${id}`}
      className={cn(ROW, !holdsTables(reservation) && 'text-muted-foreground', highlighted === id && 'animate-locate')}
    >
      <td className={cn(TOP, 'tabular-nums')}>
        <WhenCell reservation={reservation} withDay={withDay} />
      </td>
      <td className={cn(TOP, 'wrap-anywhere')}>
        <p className="font-semibold">{customerName}</p>
        <p className="text-muted-foreground">{text.takenBy(phone, createdBy.name)}</p>
        <p className="lg:hidden">{text.peopleAt(peopleOf(reservation), tablesOf(reservation))}</p>
        {note && <p>{note}</p>}
      </td>
      <td className={cn(TOP, WIDE_ONLY, 'tabular-nums', people === null && 'text-muted-foreground')}>
        {people ?? text.peopleUnknown}
      </td>
      <td className={cn(TOP, WIDE_ONLY, 'wrap-anywhere')}>{tablesOf(reservation)}</td>
      <td className={TOP}>
        <StatusBadge status={BADGE[status]}>{text.status[status]}</StatusBadge>
        {outsideHours && (
          <p className="mt-1 -ml-2">
            <Tag warning>{text.outside}</Tag>
          </p>
        )}
      </td>
      <td className={TOP}>
        <ReservationActions reservation={reservation} today={today} actions={actions} />
      </td>
    </tr>
  )
}

/** The time, with the date of the calendar after midnight. In a search that date
 *  goes first, as the form reads it back, and then which night it is. */
function WhenCell({ reservation, withDay }: { reservation: Reservation; withDay: boolean }) {
  const { businessDay, shift } = reservation
  const [date, time] = [dateOf(reservation), timeOf(reservation)]
  const isNextDate = date !== businessDay
  const text = es.reservations
  return (
    <>
      <p className="font-bold">{withDay ? formatDay(date) : time}</p>
      {withDay && <p className="text-muted-foreground">{text.dayTime(time, shift)}</p>}
      {isNextDate && <p className="text-muted-foreground">{withDay ? text.nightOf(formatDay(businessDay)) : formatDay(date)}</p>}
    </>
  )
}
