import { Popover } from 'radix-ui'
import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** What a chosen day or time looks like. */
export const PICKED = 'border border-gold-edge bg-gold text-gold-foreground hover:bg-gold hover:text-gold-foreground'

/** What the calendar and the list of times open in. It takes the focus to the
 *  choice that Tab stops at. */
export function PickerPopover({
  open,
  trigger,
  label,
  side,
  className,
  onOpenChange,
  children,
}: {
  open: boolean
  /** The button that opens it. */
  trigger: ReactElement
  label: string
  /** Where it opens. Beside the button it can use the whole height of the window,
   *  which a button in the middle of a small one needs. */
  side?: 'right'
  className?: string
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={side}
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label={label}
          className={cn(
            'z-50 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg duration-200 outline-none animate-in fade-in-0 short:p-2',
            className,
          )}
          onOpenAutoFocus={focusReached}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Not before the popover asks for it: a dialog that the picker is in would take
 *  the focus back. */
function focusReached(event: Event) {
  event.preventDefault()
  reachedIn(event.target as HTMLElement)?.focus()
}

/** The only choice that Tab stops at. */
export const reachedIn = (choices: HTMLElement | null) => choices?.querySelector<HTMLElement>('[tabindex="0"]')
