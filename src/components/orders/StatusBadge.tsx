import type { OrderStatus } from '@/lib/orders'
import { cn } from '@/lib/utils'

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

/** A word in the colours of a status. */
export function StatusBadge({
  status,
  className,
  children,
}: {
  status: OrderStatus
  className?: string
  children: string
}) {
  return (
    <span
      data-badge
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-medium',
        BADGE[status],
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-1.75 rounded-full', DOT[status])} />
      {children}
    </span>
  )
}
