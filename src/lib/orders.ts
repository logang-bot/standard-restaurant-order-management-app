import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { Api } from './api'
import type { EventClient } from './events'

export type Service = 'dine_in' | 'takeaway'
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'delivered' | 'cancelled'

/** Shapes of `/api/orders` (see backend/src/orders.rs). */
export interface OrderLine {
  itemId: number
  /** The name and price the dish had when it was added to the order. */
  name: string
  unitPriceCentavos: number
  quantity: number
  note: string
}

export interface Order {
  id: number
  businessDay: string
  /** Its number within the business day. */
  number: number
  customerName: string
  service: Service
  status: OrderStatus
  /** Cancelled by undoing the registration. */
  undone: boolean
  /** Goes up with each edit. */
  version: number
  totalCentavos: number
  createdAt: string
  createdBy: { id: number; name: string }
  lines: OrderLine[]
}

export interface OrderList {
  businessDay: string
  /** For how long an order counts for the duplicate warning. */
  duplicateMinutes: number
  /** The newest first. Also has those of the previous business day that still
   *  count for that warning. */
  orders: Order[]
}

/** The orders say who registered them, with the name they have now. */
const RELOAD_ON = ['orders.changed', 'business_day.changed', 'access.changed']

export interface OrdersValue {
  /** `undefined` until the first load. */
  list: OrderList | undefined
  /** The first load failed, so nothing is known about the orders. */
  failed: boolean
  retry: () => void
  reload: () => void
  /** Registers, edits or undoes an order, and shows it as it is saved. */
  save: (method: 'POST' | 'PUT', path: string, body: unknown) => Promise<Order>
  saveDuplicateMinutes: (minutes: number) => Promise<void>
}

/** The list with `order` in its place. */
function withOrder(list: OrderList, order: Order): OrderList {
  const others = list.orders.filter((other) => other.id !== order.id)
  return { ...list, orders: [...others, order].sort((a, b) => b.id - a.id) }
}

/** Loads the orders of today and keeps them current. Used once, by the
 *  provider. */
export function useLiveOrders(api: Api, client: EventClient, reloadCount: number): OrdersValue {
  const [list, setList] = useState<OrderList>()
  const [failed, setFailed] = useState(false)
  // As in lib/menu.ts: an answer older than the one shown is dropped.
  const sent = useRef(0)
  const shown = useRef(0)

  const load = useCallback(() => {
    const request = ++sent.current
    api
      .get<OrderList>('/api/orders')
      .then((next) => {
        if (request < shown.current) return
        shown.current = request
        setList(next)
        setFailed(false)
      })
      .catch(() => {
        // With orders on screen, keeps them; the header shows the problem.
        if (request === sent.current && shown.current === 0) setFailed(true)
      })
  }, [api])

  useEffect(load, [load, reloadCount])

  useEffect(
    () =>
      client.onEvent((event) => {
        if (RELOAD_ON.includes(event.type)) load()
      }),
    [client, load],
  )

  const retry = useCallback(() => {
    setFailed(false)
    load()
  }, [load])

  const save = useCallback<OrdersValue['save']>(
    async (method, path, body) => {
      const request = ++sent.current
      const order = await api.send<Order>(method, path, body)
      // Before the first load there is no list to put it in.
      if (shown.current === 0) return order
      // A list that was asked for later may not have a new order yet, but what
      // it says about one it has is newer.
      const newerList = request < shown.current
      shown.current = Math.max(shown.current, request)
      setList((current) => {
        if (!current) return current
        if (newerList && current.orders.some((other) => other.id === order.id)) return current
        return withOrder(current, order)
      })
      return order
    },
    [api],
  )

  const saveDuplicateMinutes = useCallback(
    async (minutes: number) => {
      await api.send<void>('PUT', '/api/orders/settings', { duplicateMinutes: minutes })
      // Until the event brings the list that goes with it.
      setList((current) => current && { ...current, duplicateMinutes: minutes })
    },
    [api],
  )

  return { list, failed, retry, reload: load, save, saveDuplicateMinutes }
}

export const OrdersContext = createContext<OrdersValue | null>(null)

export function useOrders(): OrdersValue {
  const value = useContext(OrdersContext)
  if (!value) throw new Error('useOrders must be used inside OrdersProvider')
  return value
}
