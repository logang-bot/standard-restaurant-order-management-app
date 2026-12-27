import type { Order } from '@/lib/orders'
import type { TicketOptions } from '@/lib/restaurant'
import type { Gap, Ticket, TicketDay, TicketLine } from '@/lib/tickets'

const plain = (...texts: string[]): TicketLine[] => texts.map((text) => ({ text, bold: false }))
const bold = (text: string): TicketLine => ({ text, bold: true })

/** The ticket of an order with the words of the backend, but not laid out like
 *  its tickets: only the start of the lines is real. */
export function fakeTicket(order: Order, name: string | null, options: TicketOptions): Ticket {
  const columns = options.paperMm === 80 ? 48 : 32
  const rule = '-'.repeat(columns)
  const lines = [
    ...(name ? [bold(`    ${name.toUpperCase()}`)] : []),
    ...(options.header ? plain(...options.header.split('\n')) : []),
    ...linesOf(order, rule),
    ...(options.footer ? plain(rule, ...options.footer.split('\n')) : []),
  ]
  return { paperMm: options.paperMm, columns, lines }
}

const linesOf = (order: Order, rule: string): TicketLine[] => [
  ...(order.status === 'cancelled' ? voidLines(order) : []),
  bold(`Talonario N° ${order.number}   ${order.businessDay.slice(8)}/${order.businessDay.slice(5, 7)}`),
  ...plain(`Cliente: ${order.customerName}`, rule),
  ...plain(...order.lines.map((line) => ` ${line.quantity}  ${line.name}`)),
  ...plain(`Atendido por: ${order.createdBy.name}`),
]

const voidLines = ({ undone, cancelReason }: Order): TicketLine[] => [
  bold('    *** ANULADO ***'),
  ...plain(`Motivo: ${undone ? 'Deshecho al registrar' : cancelReason}`),
]

/** The numbers of a day, or of `today` without one. */
export function fakeTicketDay(all: Order[], today: string, day: string): TicketDay {
  const businessDay = day || today
  const orders = all.filter((order) => order.businessDay === businessDay).sort((a, b) => a.number - b.number)
  return { businessDay, today, orders, missing: gapsOf(orders) }
}

const gapsOf = (orders: Order[]): Gap[] =>
  orders
    .map((order, i) => ({ from: (orders[i - 1]?.number ?? 0) + 1, to: order.number - 1 }))
    .filter(({ from, to }) => from <= to)
