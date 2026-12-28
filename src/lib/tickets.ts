import { useAnswer } from './answer'
import { RELOAD_ON as ORDERS_RELOAD_ON, type Order } from './orders'
import { RESTAURANT_CHANGED } from './restaurant'

/** Shapes of `/api/orders/{id}/ticket` (see backend/src/tickets/). */
export interface TicketLine {
  /** With the spaces that put it in its place. */
  text: string
  bold: boolean
}

export interface Ticket {
  paperMm: number
  /** Characters in a line. */
  columns: number
  lines: TicketLine[]
}

/** Numbers without an order, both ends included. */
export interface Gap {
  from: number
  to: number
}

/** Shape of `/api/tickets` (see backend/src/tickets/control.rs). */
export interface TicketDay {
  businessDay: string
  /** The current business day. */
  today: string
  /** By number. */
  orders: Order[]
  missing: Gap[]
}

/** Also has the restaurant's name and texts, and who registered the order. */
const TICKET_RELOAD_ON = [...ORDERS_RELOAD_ON, RESTAURANT_CHANGED]

/** The ticket of an order, kept current. `data` is `undefined` until the first
 *  load. `failed` is only for what has nothing in view: otherwise it stays, and
 *  the header shows the problem. */
export const useTicket = (order: number) => useAnswer<Ticket>(`/api/orders/${order}/ticket`, TICKET_RELOAD_ON)

/** The same for the numbers of a business day. Without one, today's: the backend
 *  says which day that is. Until another day loads, `data` is the last one. */
export const useTicketDay = (day: string | undefined) =>
  useAnswer<TicketDay>(day ? `/api/tickets?day=${day}` : '/api/tickets', ORDERS_RELOAD_ON)
