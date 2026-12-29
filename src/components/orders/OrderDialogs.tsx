import { TicketDialog } from '@/components/tickets/TicketDialog'
import { useToast } from '@/components/ui/toast'
import { isCode } from '@/lib/access'
import type { MenuItem } from '@/lib/menu'
import { useOrders, type Order } from '@/lib/orders'
import { es } from '@/strings/es'
import { CancelDialog } from './CancelDialog'
import { DuplicateDialog } from './DuplicateDialog'
import { moreButtonOf } from './MoreMenu'
import { SoldOutDialog } from './SoldOutDialog'
import type { QueueView } from './useQueueView'
import type { Register } from './useRegister'

/** What someone asked for, on a tile or on a card. */
export type Asked = { for: 'mark'; item: MenuItem } | { for: 'cancel' | 'ticket'; order: Order }

/** The dialogs of the order view. */
export function OrderDialogs({
  asked,
  register,
  queueView,
  onClose,
}: {
  asked: Asked | undefined
  register: Register
  queueView: QueueView
  onClose: () => void
}) {
  const today = useOrders().list?.businessDay
  const cancel = useCancel(queueView)
  const { duplicate, closeDuplicate } = register
  return (
    <>
      {asked?.for === 'mark' && <SoldOutDialog item={asked.item} onClose={onClose} />}
      {asked?.for === 'cancel' && (
        <CancelDialog
          order={queueView.current(asked.order)}
          today={today}
          onCancel={(reason) => cancel(asked.order, reason)}
          onClose={onClose}
        />
      )}
      {asked?.for === 'ticket' && (
        <TicketDialog
          order={queueView.current(asked.order)}
          today={today}
          returnFocus={() => moreButtonOf(asked.order)}
          onClose={onClose}
        />
      )}
      {duplicate && (
        <DuplicateDialog
          {...duplicate}
          returnFocus={register.returnFocus}
          onShow={() => {
            closeDuplicate()
            queueView.show(duplicate.order)
          }}
          onRegister={() => {
            closeDuplicate()
            void register.submit(duplicate.order)
          }}
          onClose={closeDuplicate}
        />
      )}
    </>
  )
}

/** Cancels an order. If it changed meanwhile, says so and loads it again. */
function useCancel({ post, labelOf, reload }: QueueView) {
  const { showDone, showError, clear } = useToast()
  return async (order: Order, reason: string) => {
    clear()
    try {
      await post(order, 'cancel', { reason })
      showDone(es.orders.cancel.done(labelOf(order)))
    } catch (err) {
      if (!isCode(err, 'order_status_changed')) throw err
      showError(es.orders.moves.changed(labelOf(order)))
      reload()
    }
  }
}
