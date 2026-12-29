import { useOffer } from '@/components/notices/useOffer'
import { useToast } from '@/components/ui/toast'
import { ApiError, errorText } from '@/lib/api'
import { UNDO_LIMIT_MS, type Order } from '@/lib/orders'
import { es } from '@/strings/es'
import { useDraft } from './DraftProvider'

/** How long a registration or an emptied bar can be undone. */
export const UNDO_MS = 8000

/** The refusals that asking again doesn't change. */
const CAN_NOT_UNDO = ['order_undo_expired', 'order_not_editable', 'order_not_found']

/** Until when to offer the undo of a registration, from now. */
const undoUntil = (order: Order) =>
  Math.min(Date.now() + UNDO_MS, new Date(order.createdAt).getTime() + UNDO_LIMIT_MS)

const hasCode = (err: unknown, ...codes: string[]) => err instanceof ApiError && codes.includes(err.code)

/** The last order that was registered, while that can be undone. */
export function useUndoRegistration() {
  const { undo } = useDraft()
  const { showDone, showError, clear } = useToast()
  const [registered, setRegistered] = useOffer<Order>()
  const text = es.orders.bar

  function couldNot(order: Order, err: unknown) {
    showError(hasCode(err, 'network') ? text.notUndone(order.number) : errorText(err))
    setRegistered(hasCode(err, ...CAN_NOT_UNDO) ? undefined : { value: order, until: undoUntil(order) })
  }

  return {
    registered,
    /** Resolves to whether there was time left: an earlier try can have saved it
     *  long ago. */
    offer(order: Order) {
      const until = undoUntil(order)
      if (until <= Date.now()) return false
      setRegistered({ value: order, until })
      return true
    },
    async undoRegistration(order: Order) {
      clear()
      try {
        if (!(await undo(order))) return
        setRegistered(undefined)
        showDone(text.undone(order.number))
      } catch (err) {
        couldNot(order, err)
      }
    },
  }
}
