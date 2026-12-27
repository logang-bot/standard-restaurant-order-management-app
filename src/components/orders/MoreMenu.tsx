import { BanIcon, EllipsisIcon, ReceiptTextIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import type { Order } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

const MORE = 'data-more-of'

/** For the buttons of an order that is being edited. Faded, the text couldn't
 *  be read. */
export const OFF =
  'disabled:border-border disabled:bg-muted disabled:text-muted-foreground not-aria-busy:disabled:opacity-100'

/** The **⋯** of an order, if its card is in the page. */
export const moreButtonOf = (order: Order) =>
  document.querySelector<HTMLElement>(`[${MORE}="${order.id}"]`)

/** The **⋯** of a card: its ticket and, while it can be cancelled, that. */
export function MoreMenu({
  order,
  label,
  disabled,
  onTicket,
  onCancel,
}: {
  order: Order
  /** What it is called, for screen readers. */
  label: string
  disabled: boolean
  onTicket: () => void
  /** Asks for the reason. */
  onCancel?: () => void
}) {
  const [open, setOpen] = useState(false)
  /** It was closed by choosing something, which gets the focus. */
  const chosen = useRef(false)
  const text = es.orders.cancel

  function change(next: boolean) {
    if (next) chosen.current = false
    setOpen(next)
  }

  function choose(action: () => void) {
    chosen.current = true
    action()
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
          <Entry icon={<ReceiptTextIcon />} onSelect={() => choose(onTicket)}>
            {es.tickets.see}
          </Entry>
          {onCancel && (
            <Entry icon={<BanIcon />} danger onSelect={() => choose(onCancel)}>
              {text.confirm}
            </Entry>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function Entry({
  icon,
  danger = false,
  onSelect,
  children,
}: {
  icon: ReactNode
  danger?: boolean
  onSelect: () => void
  children: string
}) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-md px-3 pr-6 font-semibold outline-none data-highlighted:bg-secondary',
        danger && 'text-destructive-text',
      )}
      onSelect={onSelect}
    >
      <span aria-hidden="true" className="[&_svg]:size-5">
        {icon}
      </span>
      {children}
    </DropdownMenu.Item>
  )
}
