import { EyeIcon, TriangleAlertIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatRelative } from '@/lib/dates'
import type { Order } from '@/lib/orders'
import { es } from '@/strings/es'
import type { Match } from './DraftProvider'
import { OrderCard } from './OrderCard'

/** The order in the bar looks like one that was registered a moment ago. */
export function DuplicateDialog({
  order,
  match,
  returnFocus,
  onShow,
  onRegister,
  onClose,
}: {
  order: Order
  match: Match
  /** What gets the focus when it has closed. */
  returnFocus: () => void
  onShow: () => void
  onRegister: () => void
  onClose: () => void
}) {
  const show = useRef<HTMLButtonElement>(null)
  const [now] = useState(() => new Date())
  const text = es.orders.duplicate
  const when = formatRelative(new Date(order.createdAt), now)
  const who = order.createdBy.name
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-1rem)] gap-5 overflow-y-auto"
        // The second click of a double click on *Registrar* lands outside.
        onInteractOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          show.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          returnFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <TriangleAlertIcon aria-hidden="true" className="size-6 shrink-0 text-warning" />
            {text.title}
          </DialogTitle>
          <DialogDescription>
            {match === 'items'
              ? text.items(order.number, who, when)
              : text.customer(order.customerName, order.number, who, when)}
          </DialogDescription>
        </DialogHeader>
        <OrderCard order={order} now={now} />
        <DialogFooter>
          <Button variant="outline" onClick={onRegister}>
            {text.registerAnyway}
          </Button>
          <Button ref={show} onClick={onShow}>
            <EyeIcon aria-hidden="true" />
            {text.show}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
