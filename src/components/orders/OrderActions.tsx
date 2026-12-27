import {
  BanIcon, ChefHatIcon, CircleCheckIcon, EllipsisIcon, HandPlatterIcon, type LucideIcon,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Order, OrderStatus } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const ICON: Partial<Record<OrderStatus, LucideIcon>> = {
  new: ChefHatIcon,
  preparing: CircleCheckIcon,
  ready: HandPlatterIcon,
}

const MORE = 'data-more-of'

/** While its order is being edited. Faded, the text couldn't be read. */
const OFF = 'disabled:border-border disabled:bg-muted disabled:text-muted-foreground not-aria-busy:disabled:opacity-100'

/** The **⋯** of an order, if its card is in the page and has one. */
export const moreButtonOf = (order: Order) =>
  document.querySelector<HTMLElement>(`[${MORE}="${order.id}"]`)

/** What can be done with an order in progress. */
export function OrderActions({
  order,
  label,
  next,
  busy,
  disabled,
  onMove,
  onCancel,
}: {
  order: Order
  /** What it is called, for screen readers. */
  label: string
  /** The one to work on next, whose button stands out a little. */
  next: boolean
  /** A request about it is on its way. */
  busy: boolean
  disabled: boolean
  onMove: () => void
  /** Asks for the reason. */
  onCancel: () => void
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
          OFF,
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
      <MoreMenu order={order} label={label} disabled={disabled} onCancel={onCancel} />
    </div>
  )
}

function MoreMenu({
  order,
  label,
  disabled,
  onCancel,
}: {
  order: Order
  label: string
  disabled: boolean
  onCancel: () => void
}) {
  const [open, setOpen] = useState(false)
  /** It was closed by choosing something, which gets the focus. */
  const chosen = useRef(false)
  const text = es.orders.cancel

  function change(next: boolean) {
    if (next) chosen.current = false
    setOpen(next)
  }

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={change}>
      {/* Radix opens and closes it with the press. Here it is the click: a
          finger that scrolls makes none, and the second one of a double click
          can be told apart, so it doesn't close what the first one opened. */}
      <DropdownMenu.Trigger
        asChild
        onPointerDown={(event) => event.preventDefault()}
        onClick={(event) => event.detail < 2 && change(!open)}
      >
        <Button
          {...{ [MORE]: order.id }}
          variant="outline"
          size="icon"
          aria-label={text.moreOf(label)}
          title={text.more}
          disabled={disabled}
          className={cn('size-11 text-muted-foreground', OFF)}
        >
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-50 rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg duration-200 outline-none animate-in fade-in-0"
          onInteractOutside={(event) => {
            // Its button closes it by itself.
            if (moreButtonOf(order)?.contains(event.target as Node)) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            if (chosen.current) event.preventDefault()
          }}
        >
          <DropdownMenu.Item
            className="flex min-h-11 items-center gap-3 rounded-md px-3 pr-6 font-semibold text-destructive-text outline-none data-highlighted:bg-secondary"
            onSelect={() => {
              chosen.current = true
              onCancel()
            }}
          >
            <BanIcon aria-hidden="true" className="size-5" />
            {text.confirm}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
