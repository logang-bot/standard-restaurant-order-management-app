import { BanIcon, ReceiptTextIcon } from 'lucide-react'
import { ActionsMenu } from '@/components/ui/actions-menu'
import type { Order } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const MORE = 'data-more-of'

/** The **⋯** of an order, if its card is in the page. */
export const moreButtonOf = (order: Order) =>
  document.querySelector<HTMLElement>(`[${MORE}="${order.id}"]`)

/** The **⋯** of a card: its ticket and, while it can be cancelled, that. */
export function MoreMenu({
  order,
  label,
  disabled,
  quiet = false,
  onTicket,
  onCancel,
}: {
  order: Order
  /** What it is called, for screen readers. */
  label: string
  disabled: boolean
  /** On a small card, which it doesn't make taller. */
  quiet?: boolean
  onTicket: () => void
  /** Asks for the reason. */
  onCancel?: () => void
}) {
  const text = es.orders.cancel
  const ticket = { icon: <ReceiptTextIcon />, text: es.tickets.see, onSelect: onTicket }
  const cancel = onCancel && { icon: <BanIcon />, text: text.confirm, danger: true, onSelect: onCancel }
  return (
    <ActionsMenu
      {...{ [MORE]: order.id }}
      label={text.moreOf(label)}
      title={text.more}
      disabled={disabled}
      variant={quiet ? 'ghost' : 'outline'}
      className={cn('size-11', quiet && '-my-2 -mr-2')}
      actions={cancel ? [ticket, cancel] : [ticket]}
    />
  )
}
