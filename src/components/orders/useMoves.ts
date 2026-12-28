import { useRef, useState } from 'react'
import { useHere } from '@/components/notices/useHere'
import { useOffer } from '@/components/notices/useOffer'
import { useToast } from '@/components/ui/toast'
import { ApiError, errorText } from '@/lib/api'
import { UNDO_LIMIT_MS, type Order, type OrderStatus } from '@/lib/orders'
import { es } from '@/strings/es'

/** How long the undo of a move is offered. */
export const MOVE_UNDO_MS = 5000

/** The next step of each status. The backend decides (backend/src/orders.rs). */
const NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  new: 'preparing',
  preparing: 'ready',
  ready: 'delivered',
}

/** The refusals that asking again doesn't change. */
const FINAL = ['order_undo_expired', 'order_status_changed', 'order_not_found']

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown')

/** An order as a move left it, and when that was. */
interface Moved {
  order: Order
  at: number
}

export interface Moves {
  /** A request about it is on its way. */
  isBusy: (order: Order) => boolean
  /** Takes an order to its next status. */
  move: (order: Order) => void
  /** The last move, while its undo is offered. */
  last: { value: Moved; until: number } | undefined
  undo: () => void
}

/** Moves orders on, one request at a time for each, and undoes the last move.
 *  An order changes on screen with the answer, not before it. */
export function useMoves({
  labelOf,
  post,
  reload,
}: {
  /** How the messages call an order. */
  labelOf: (order: Order) => string
  /** Sends a change of an order, and shows it as it is saved. */
  post: (order: Order, action: string, body: unknown) => Promise<Order>
  reload: () => void
}): Moves {
  const { showDone, showError, clear } = useToast()
  const here = useHere()
  const [last, setLast] = useOffer<Moved>()
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set())
  // State is too late to stop a second click.
  const underWay = useRef(new Set<number>())
  const text = es.orders.moves

  /** Runs a request about an order, unless there is one. `unreachable` is for
   *  when no answer came: it could have been saved in spite of that. */
  async function run(order: Order, unreachable: string, request: () => Promise<void>) {
    if (underWay.current.has(order.id)) return
    underWay.current.add(order.id)
    setBusy(new Set(underWay.current))
    clear()
    try {
      await request()
    } catch (err) {
      const code = codeOf(err)
      if (code === 'order_status_changed') {
        showError(text.changed(labelOf(order)))
        reload()
      } else if (code !== 'session_required') {
        // Without a current user the app is asking who is working.
        showError(code === 'network' ? unreachable : errorText(err))
      }
    } finally {
      underWay.current.delete(order.id)
      setBusy(new Set(underWay.current))
    }
  }

  function move(order: Order) {
    const to = NEXT[order.status]
    if (!to) return
    void run(order, text.notMoved(labelOf(order), order.status, to), async () => {
      const moved = await post(order, 'status', { to })
      const at = Date.now()
      if (here.current) setLast({ value: { order: moved, at }, until: at + MOVE_UNDO_MS })
      else showDone(text.moved(labelOf(moved), moved.status))
    })
  }

  function undo() {
    if (!last) return
    const { value } = last
    const { order, at } = value
    /** Unless there is a newer move by now. */
    const offer = (next: typeof last | undefined) =>
      setLast((current) => (current && current.value !== value ? current : next))
    void run(order, text.notUndone(labelOf(order), order.status), async () => {
      try {
        await post(order, 'status/undo', { from: order.status })
        offer(undefined)
      } catch (err) {
        const until = Math.min(Date.now() + MOVE_UNDO_MS, at + UNDO_LIMIT_MS)
        const over = FINAL.includes(codeOf(err)) || until <= Date.now()
        offer(over ? undefined : { value, until })
        throw err
      }
    })
  }

  return { isBusy: (order) => busy.has(order.id), move, last, undo }
}
