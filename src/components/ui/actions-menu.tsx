import { EllipsisIcon } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useRef, useState, type ReactNode } from 'react'
import { Button, READABLE_DISABLED } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface MenuAction {
  icon: ReactNode
  text: string
  danger?: boolean
  onSelect: () => void
}

/** A **⋯** with what can be done with something, besides its main button. */
export function ActionsMenu({
  label,
  actions,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'children'> & {
  /** What it is for, for screen readers. */
  label: string
  actions: MenuAction[]
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  /** It was closed by choosing something, which gets the focus. */
  const chosen = useRef(false)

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
          ref={trigger}
          variant="outline"
          size="icon"
          aria-label={label}
          className={cn('text-muted-foreground', READABLE_DISABLED, className)}
          {...props}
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
            if (trigger.current?.contains(event.target as Node)) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            if (chosen.current) event.preventDefault()
          }}
        >
          {actions.map(({ icon, text, danger, onSelect }) => (
            <DropdownMenu.Item
              key={text}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-md px-3 pr-6 font-semibold outline-none data-highlighted:bg-secondary',
                danger && 'text-destructive-text',
              )}
              onSelect={() => {
                chosen.current = true
                onSelect()
              }}
            >
              <span aria-hidden="true" className="[&_svg]:size-5">
                {icon}
              </span>
              {text}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
