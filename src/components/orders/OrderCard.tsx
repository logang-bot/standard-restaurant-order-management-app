import { PencilIcon, ShoppingBagIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { formatRelative, formatShortDate, localDate } from '@/lib/dates'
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

/** One registered order. */
export function OrderCard({
  order,
  now,
  today,
  compact = false,
  next = false,
  highlighted = false,
  onEdit,
  canEdit = true,
  children,
}: {
  order: Order
  now: Date
  /** The business day. An order of another one says which. */
  today?: string
  /** Smaller, without its dishes. One that was undone always is. */
  compact?: boolean
  /** The one to work on next. */
  next?: boolean
  highlighted?: boolean
  onEdit?: () => void
  /** Not while another one is being edited, or `later` when one is being saved.
   *  The button keeps its place, so the cards don't move. */
  canEdit?: boolean | 'later'
  /** What can be done with it, at the bottom. */
  children?: ReactNode
}) {
  const text = es.orders.today
  const { undone, cancelReason } = order
  const small = compact || undone
  const otherDay = !!today && order.businessDay !== today
  const registered = (
    <>
      <span className="whitespace-nowrap">{formatRelative(new Date(order.createdAt), now)}</span>{' '}
      {text.by(order.createdBy.name)}
    </>
  )
  let about: ReactNode = registered
  if (undone) about = text.undone
  else if (cancelReason) about = text.reason(cancelReason)
  // "Has it gone out?" is what it is asked for.
  else if (order.status === 'delivered' && order.finishedAt) {
    about = text.delivered(formatRelative(new Date(order.finishedAt), now))
  }
  return (
    <article
      className={cn(
        'relative space-y-2 rounded-md border px-4 py-3',
        small ? 'text-muted-foreground' : 'bg-card text-card-foreground shadow-sm',
        next && 'border-primary',
        highlighted && 'animate-locate',
      )}
    >
      {next && (
        <span className="absolute -top-2.5 left-3 flex h-5 items-center rounded-full bg-primary px-2 text-xs font-bold tracking-wider text-primary-foreground uppercase">
          {text.next}
        </span>
      )}
      {/* With a date there is no room left for the name, which goes below. */}
      <div className={cn('flex items-baseline gap-x-2 gap-y-1', otherDay && 'flex-wrap')}>
        <span data-number className={cn('font-extrabold tabular-nums', !small && 'text-lg')}>
          {text.number(order.number)}
        </span>
        {otherDay && (
          <span className="flex-1 whitespace-nowrap text-muted-foreground">
            {text.day(formatShortDate(localDate(order.businessDay), now))}
          </span>
        )}
        <span
          className={cn(
            'min-w-0 leading-snug font-bold wrap-anywhere',
            otherDay ? 'order-last basis-full' : 'flex-1',
            !small && 'text-lg/6',
            order.status === 'cancelled' && 'line-through',
          )}
        >
          {order.customerName}
        </span>
        <span
          data-badge
          className={cn(
            'inline-flex h-6 shrink-0 items-center gap-2 self-start rounded-full px-3 text-xs font-bold',
            BADGE[order.status],
          )}
        >
          <span aria-hidden="true" className={cn('size-1.75 rounded-full', DOT[order.status])} />
          {text.status[order.status]}
        </span>
      </div>
      {small ? (
        <p className="wrap-anywhere">{about}</p>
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
          {cancelReason && <p className="wrap-anywhere">{text.reason(cancelReason)}</p>}
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 wrap-anywhere text-muted-foreground">{registered}</p>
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
          {children}
        </>
      )}
    </article>
  )
}
