import type { Order, OrderList, OrderStatus, QueueOrder } from './orders'

/** For how long a finished order stays in view. */
const FINISHED_MS = 10 * 60_000

/** The groups of the orders in progress, from top to bottom. */
export const GROUPS: Record<QueueOrder, OrderStatus[]> = {
  ready_first: ['ready', 'new', 'preparing'],
  new_first: ['new', 'preparing', 'ready'],
}

export const isFinished = ({ status }: Order) => status === 'delivered' || status === 'cancelled'

const since = (time: string, now: Date) => now.getTime() - new Date(time).getTime()

export interface Queue {
  /** In progress: group by group, the oldest first. */
  active: Order[]
  /** Delivered, cancelled or undone a moment ago, the last one first. */
  finished: Order[]
  /** The one to work on next. */
  next: Order | undefined
  /** The day has no orders at all. */
  none: boolean
}

/** Today's orders as they are worked on. */
export function queueOf(list: OrderList, now: Date): Queue {
  // The backend also lists those of the day before that can still be a
  // duplicate. That ends without any event, as the time of a finished one does.
  const orders = list.orders.filter(
    (order) =>
      order.businessDay === list.businessDay ||
      since(order.createdAt, now) < list.duplicateMinutes * 60_000,
  )
  // By ID and not by time, which goes back when someone corrects the clock.
  const oldestFirst = [...orders].sort((a, b) => a.id - b.id)
  const withStatus = (status: OrderStatus) => oldestFirst.filter((order) => order.status === status)
  const finishedAt = (order: Order) => order.finishedAt ?? order.createdAt

  return {
    active: GROUPS[list.queueOrder].flatMap(withStatus),
    finished: orders
      .filter((order) => isFinished(order) && since(finishedAt(order), now) < FINISHED_MS)
      .sort((a, b) => Date.parse(finishedAt(b)) - Date.parse(finishedAt(a)) || b.id - a.id),
    // Whatever the groups: what is new has waited without anyone starting it.
    next: GROUPS.new_first.flatMap(withStatus)[0],
    none: orders.length === 0,
  }
}
