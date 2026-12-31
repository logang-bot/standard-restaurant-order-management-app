import { useAnswer } from './answer'
import type { CategoryColor } from './menu'

/** A period by its name. The backend knows which days it means today. */
export const NAMED = ['today', 'yesterday', 'this_week', 'this_month', 'last_month'] as const
export type Named = (typeof NAMED)[number]

/** Business days, both included. */
export interface Days {
  from: string
  to: string
}

/** The period that was chosen. */
export type Choice = Named | Days

/** Shapes of `/api/sales` (see backend/src/sales/). */
export interface Amount {
  orders: number
  totalCentavos: number
}

export interface Timeline {
  unit: 'day' | 'month'
  bars: (Days & Amount)[]
}

export type Hour = Amount & { hour: number }

interface Sold {
  quantity: number
  totalCentavos: number
}

export type SoldCategory = Sold & { id: number; name: string; color: CategoryColor }
export type SoldDish = Sold & { id: number; name: string; categoryId: number }

export interface Cancelled {
  orders: number
  /** The 10 most common ones at most. `null` for the orders that were undone. */
  reasons: { reason: string | null; orders: number }[]
  /** Orders with any other reason. */
  others: number
}

export interface Sales extends Days, Amount {
  /** The current business day. */
  today: string
  /** `null` without orders. */
  averageCentavos: number | null
  services: { dineIn: Amount; takeaway: Amount }
  /** `null` for a single day. */
  timeline: Timeline | null
  hours: Hour[]
  /** The largest amount first. */
  categories: SoldCategory[]
  /** The largest quantity first. */
  dishes: SoldDish[]
  cancelled: Cancelled
}

/** Also when all of them were cancelled. */
export const hasOrders = ({ orders, cancelled }: Sales) => orders + cancelled.orders > 0

const RELOAD_ON = ['orders.changed', 'menu.changed', 'business_day.changed']

export const salesPath = (choice: Choice) =>
  typeof choice === 'string' ? `/api/sales?period=${choice}` : `/api/sales?from=${choice.from}&to=${choice.to}`

/** The sales of a period, kept current. Until another one loads, `data` is the
 *  last one. Without a period, because they can't be read now, there is nothing. */
export const useSales = (choice: Choice | undefined) => useAnswer<Sales>(choice && salesPath(choice), RELOAD_ON)
