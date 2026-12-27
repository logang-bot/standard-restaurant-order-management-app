import { ChefHatIcon, CircleCheckIcon, HandPlatterIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, READABLE_DISABLED } from '@/components/ui/button'
import type { Order, OrderStatus } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const ICON: Partial<Record<OrderStatus, LucideIcon>> = {
  new: ChefHatIcon,
  preparing: CircleCheckIcon,
  ready: HandPlatterIcon,
}

/** What can be done with an order in progress: its next step, and the rest. */
export function OrderActions({
  order,
  label,
  next,
  busy,
  disabled,
  menu,
  onMove,
}: {
  order: Order
  /** What it is called, for screen readers. */
  label: string
  /** The one to work on next, whose button stands out a little. */
  next: boolean
  /** A request about it is on its way. */
  busy: boolean
  disabled: boolean
  /** Its **⋯**. */
  menu: ReactNode
  onMove: () => void
}) {
  const text = es.orders.moves
  const step = text.steps[order.status]
  const Icon = ICON[order.status]
  if (!step || !Icon) return null
  return (
    <div className="flex gap-2 pt-1">
      <Button
        variant="outline"
        aria-label={text.stepOf(step, label)}
        // Not disabled while it is busy, or it would lose the focus.
        aria-busy={busy}
        disabled={disabled}
        className={cn(
          'h-11 min-w-0 flex-1 has-[>svg]:px-2',
          READABLE_DISABLED,
          // Only Registrar is solid.
          next && 'border-transparent bg-accent text-accent-foreground hover:border-primary hover:bg-accent hover:text-accent-foreground',
        )}
        // After the first click of a double click it is already the button of
        // the following step. The same goes for Enter held down, and for an
        // Enter after a click, which was meant for something else. With the
        // keyboard, `detail` is 0 and the focus stays.
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur()
          if (event.detail < 2) onMove()
        }}
        onKeyDown={(event) => event.repeat && event.preventDefault()}
      >
        <Icon aria-hidden="true" />
        {step}
      </Button>
      {menu}
    </div>
  )
}
