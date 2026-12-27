import { PencilIcon, ShoppingBagIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatRelative, formatShortDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import type { Order, OrderStatus } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

// Written out, because Tailwind only generates the classes it finds.
const BADGE: Record<OrderStatus, string> = {
  new: 'bg-status-new-bg text-status-new-text',
  preparing: 'bg-status-preparing-bg text-status-preparing-text',
  ready: 'bg-status-ready-bg text-status-ready-text',
  delivered: 'bg-status-delivered-bg text-status-delivered-text',
  cancelled: 'bg-status-cancelled-bg text-status-cancelled-text',
}
const DOT: Record<OrderStatus, string> = {
  new: 'bg-status-new-dot',
  preparing: 'bg-status-preparing-dot',
  ready: 'bg-status-ready-dot',
  delivered: 'bg-status-delivered-dot',
  cancelled: 'bg-status-cancelled-dot',
}

/** `2026-12-26` as a date of this laptop, whatever its time zone. */
function localDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year!, month! - 1, date)
}

/** One registered order. */
export function OrderCard({
  order,
  now,
  today,
  highlighted = false,
  onEdit,
  canEdit = true,
}: {
  order: Order
  now: Date
  /** The business day. An order of another one says which. */
  today?: string
  highlighted?: boolean
  onEdit?: () => void
  /** Not while another one is being edited, or `later` when one is being saved.
   *  The button keeps its place, so the cards don't move. */
  canEdit?: boolean | 'later'
}) {
  const text = es.orders.today
  const { undone } = order
  return (
    <article
      className={cn(
        'min-h-0 space-y-2 rounded-md border px-4 py-3',
        undone ? 'text-muted-foreground' : 'bg-card text-card-foreground shadow-sm',
        highlighted && 'animate-locate',
      )}
    >
      <div className="flex items-baseline gap-2">
        <span data-number className={cn('font-extrabold tabular-nums', !undone && 'text-lg')}>
          {text.number(order.number)}
        </span>
        {today && order.businessDay !== today && (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatShortDate(localDate(order.businessDay), now)}
          </span>
        )}
        <span
          className={cn(
            'min-w-0 flex-1 leading-snug font-bold wrap-anywhere',
            undone ? 'line-through' : 'text-lg/6',
          )}
        >
          {order.customerName}
        </span>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center gap-2 self-start rounded-full px-3 text-xs font-bold',
            BADGE[order.status],
          )}
        >
          <span aria-hidden="true" className={cn('size-1.75 rounded-full', DOT[order.status])} />
          {text.status[order.status]}
        </span>
      </div>
      {undone ? (
        <p>{text.undone}</p>
      ) : (
        <>
          <ul className="space-y-0.5">
            {order.lines.map((line) => (
              <li key={line.itemId} className="flex gap-2">
                <span className="font-bold tabular-nums">{text.quantity(line.quantity)}</span>
                <span className="flex min-w-0 flex-wrap gap-x-2">
                  <span className="min-w-0 wrap-anywhere">{line.name}</span>
                  {line.note && (
                    <span className="min-w-0 rounded-sm bg-warning-soft px-2 font-semibold wrap-anywhere text-warning-text">
                      {line.note}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {order.service === 'takeaway' && (
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShoppingBagIcon aria-hidden="true" className="size-4" />
                {es.orders.bar.services.takeaway}
              </span>
            )}
            <span className="ml-auto font-bold tabular-nums">{formatMoney(order.totalCentavos)}</span>
          </div>
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 wrap-anywhere text-muted-foreground">
              <span className="whitespace-nowrap">{formatRelative(new Date(order.createdAt), now)}</span>{' '}
              {text.by(order.createdBy.name)}
            </p>
            {onEdit && (
              <Button
                variant="outline"
                aria-label={text.edit(order.number)}
                disabled={canEdit === 'later'}
                style={{ visibility: canEdit ? undefined : 'hidden' }}
                onClick={onEdit}
              >
                <PencilIcon aria-hidden="true" className="size-4" />
                {es.common.edit}
              </Button>
            )}
          </div>
        </>
      )}
    </article>
  )
}
