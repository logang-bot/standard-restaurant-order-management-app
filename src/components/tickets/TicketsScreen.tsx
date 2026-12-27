import {
  ChevronLeftIcon, ChevronRightIcon, CircleCheckIcon, ReceiptTextIcon, TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { EmptyState, LoadFailed, ScreenHeading } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { StatusBadge } from '@/components/orders/StatusBadge'
import { Button, READABLE_DISABLED } from '@/components/ui/button'
import { addDays } from '@/lib/calendar'
import { formatShortDate, formatTime, localDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import type { Order } from '@/lib/orders'
import { useTicketDay, type Gap, type TicketDay } from '@/lib/tickets'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { DayPicker } from './DayPicker'
import { TicketDialog } from './TicketDialog'

/** Closer together in a narrow window, where the button is only its icon. */
const NARROW_CELL = cn(CELL, 'max-lg:px-2')
const NARROW_HEAD = cn(HEAD, 'max-lg:px-2')

const isVoid = (order: Order) => order.status === 'cancelled'

const rowId = (order: Order) => `ticket-${order.id}`

/** *Talonarios*: every number of one business day, and whether any is missing.
 *  Without a chosen day it follows the current one. */
export function TicketsScreen() {
  const [chosenDay, setChosenDay] = useState<string>()
  const { data, failed, retry } = useTicketDay(chosenDay)
  const [openTicket, setOpenTicket] = useState<Order>()
  const shown = failed ? undefined : data
  const text = es.tickets
  return (
    <div className="max-w-4xl space-y-6">
      <ScreenHeading title={text.title} count={shown && countOf(shown)}>
        {data && (
          <DayButtons
            day={shown?.businessDay ?? chosenDay ?? data.today}
            goingTo={chosenDay ?? data.today}
            today={data.today}
            onGo={(day) => setChosenDay(day === data.today ? undefined : day)}
          />
        )}
      </ScreenHeading>
      {failed && <LoadFailed text={text.dayFailed} onRetry={retry} />}
      {shown?.orders.length === 0 && (
        <EmptyState title={shown.businessDay === shown.today ? es.orders.today.empty : text.none} />
      )}
      {shown && shown.orders.length > 0 && (
        <>
          <Numbering missing={shown.missing} />
          <TicketTable orders={shown.orders} onTicket={setOpenTicket} />
        </>
      )}
      {openTicket && (
        <TicketDialog
          order={data?.orders.find((order) => order.id === openTicket.id) ?? openTicket}
          today={data?.today}
          returnFocus={() => document.querySelector(`#${rowId(openTicket)} button`)}
          onClose={() => setOpenTicket(undefined)}
        />
      )}
    </div>
  )
}

/** The day of the answer, so it is always the one of the rows. */
function countOf({ businessDay, today, orders }: TicketDay): string {
  const voided = orders.filter(isVoid).length
  const day = formatShortDate(localDate(businessDay))
  return [
    businessDay === today ? es.tickets.todayIs(day) : day,
    ...(orders.length > 0 ? [es.tickets.issuedCount(orders.length - voided), es.tickets.voidCount(voided)] : []),
  ].join(' · ')
}

function DayButtons({
  day,
  goingTo,
  today,
  onGo,
}: {
  /** The one in view. */
  day: string
  /** The one that is wanted, which may not have loaded yet. */
  goingTo: string
  today: string
  onGo: (day: string) => void
}) {
  const text = es.tickets
  const isToday = goingTo >= today
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" className={READABLE_DISABLED} disabled={isToday} onClick={() => onGo(today)}>
        {text.today}
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={text.dayBefore}
        title={text.dayBefore}
        onClick={() => onGo(addDays(goingTo, -1))}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      <DayPicker day={day} today={today} onPick={onGo} />
      <Button
        variant="outline"
        size="icon"
        aria-label={text.dayAfter}
        title={text.dayAfter}
        className={READABLE_DISABLED}
        disabled={isToday}
        onClick={() => onGo(addDays(goingTo, 1))}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </div>
  )
}

/** Whether every number up to the last one has its order. */
function Numbering({ missing }: { missing: Gap[] }) {
  const text = es.tickets
  if (missing.length === 0) {
    return (
      <p className="flex items-center gap-2 font-semibold text-success-text">
        <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0" />
        {text.noGaps}
      </p>
    )
  }
  return (
    <div className="flex gap-3 rounded-md bg-warning-soft px-4 py-3 text-warning-text">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{text.missing(missing)}</p>
        <p className="measure">{text.missingHint}</p>
      </div>
    </div>
  )
}

function TicketTable({ orders, onTicket }: { orders: Order[]; onTicket: (order: Order) => void }) {
  const text = es.tickets
  return (
    <table className={TABLE} aria-label={text.title}>
      <thead>
        <tr>
          <th className={NARROW_HEAD}>{text.number}</th>
          <th className={NARROW_HEAD}>{text.time}</th>
          <th className={cn(NARROW_HEAD, 'w-full')}>{es.orders.bar.customer}</th>
          <th className={NARROW_HEAD}>{text.status}</th>
          <th className={cn(NARROW_HEAD, 'text-right')}>{text.total}</th>
          <th className={NARROW_HEAD}>
            <span className="sr-only">{es.items.actions}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => (
          <TicketRow key={order.id} order={order} onTicket={() => onTicket(order)} />
        ))}
      </tbody>
    </table>
  )
}

function TicketRow({ order, onTicket }: { order: Order; onTicket: () => void }) {
  const text = es.tickets
  const voided = isVoid(order)
  const { undone, reason } = es.orders.today
  return (
    <tr id={rowId(order)} className={ROW}>
      <td className={cn(NARROW_CELL, 'font-extrabold tabular-nums')}>{order.number}</td>
      <td className={cn(NARROW_CELL, 'tabular-nums')}>{formatTime(new Date(order.createdAt))}</td>
      <td className={cn(NARROW_CELL, 'wrap-anywhere')}>
        <p className="font-semibold">{order.customerName}</p>
        {order.undone && <p className="text-muted-foreground">{undone}</p>}
        {order.cancelReason && <p className="text-muted-foreground">{reason(order.cancelReason)}</p>}
      </td>
      <td className={NARROW_CELL}>
        <StatusBadge status={voided ? 'cancelled' : 'ready'}>{voided ? text.voided : text.issued}</StatusBadge>
      </td>
      <td
        className={cn(
          NARROW_CELL,
          'text-right font-semibold whitespace-nowrap tabular-nums',
          voided && 'text-muted-foreground line-through',
        )}
      >
        {formatMoney(order.totalCentavos)}
      </td>
      <td className={NARROW_CELL}>
        <Button
          variant="ghost"
          className="max-lg:size-10 max-lg:p-0"
          aria-label={text.seeOf(es.orders.today.number(order.number))}
          title={text.see}
          onClick={onTicket}
        >
          <ReceiptTextIcon aria-hidden="true" />
          <span className="max-lg:hidden">{text.see}</span>
        </Button>
      </td>
    </tr>
  )
}
