import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { es } from '@/strings/es'
import type { Api } from './api'
import { formatShortDate, localDate } from './dates'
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
  /** Why it was cancelled, unless it was undone. */
  cancelReason: string | null
  /** When it was delivered or cancelled. */
  finishedAt: string | null
  /** Goes up with each edit. */
  version: number
  totalCentavos: number
  createdAt: string
  createdBy: { id: number; name: string }
  lines: OrderLine[]
}

/** How the orders in progress are grouped: the ready ones or the new ones on
 *  top. */
export type QueueOrder = 'ready_first' | 'new_first'

export interface OrderSettings {
  /** For how long an order counts for the duplicate warning. */
  duplicateMinutes: number
  queueOrder: QueueOrder
}

export interface OrderList extends OrderSettings {
  businessDay: string
  /** The newest first. Also has those of the previous business day that still
   *  count for that warning. */
  orders: Order[]
}

/** *#12*, or *#12 · 20 dic* when it isn't of `today`: other days have a #12
 *  too. */
export function orderLabel({ number, businessDay }: Order, today: string | undefined, now?: Date): string {
  const text = es.orders.today
  if (!today || businessDay === today) return text.number(number)
  return `${text.number(number)} ${text.day(formatShortDate(localDate(businessDay), now))}`
}

/** For how long the backend undoes a registration or a move
 *  (backend/src/orders.rs). */
export const UNDO_LIMIT_MS = 30_000

/** The orders say who registered them, with the name they have now. */
export const RELOAD_ON = ['orders.changed', 'business_day.changed', 'access.changed']

export interface OrdersValue {
  /** `undefined` until the first load. */
  list: OrderList | undefined
  /** The first load failed, so nothing is known about the orders. */
  failed: boolean
  retry: () => void
  reload: () => void
  /** Registers or changes an order, and shows it as it is saved. */
  save: (method: 'POST' | 'PUT', path: string, body: unknown) => Promise<Order>
  /** Saves only the settings it gets. */
  saveSettings: (changes: Partial<OrderSettings>) => Promise<void>
}

/** The list with `order` in its place. One of an earlier day, which a search
 *  found, has none unless it is there already. */
function withOrder(list: OrderList, order: Order): OrderList {
  const others = list.orders.filter((other) => other.id !== order.id)
  if (others.length === list.orders.length && order.businessDay < list.businessDay) return list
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
  /** The request that brought the list. The answers to other changes came
   *  after it. */
  const listed = useRef(0)

  const load = useCallback(() => {
    const request = ++sent.current
    api
      .get<OrderList>('/api/orders')
      .then((next) => {
        if (request < shown.current) return
        shown.current = request
        listed.current = request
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
      const newerList = request < listed.current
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

  const saveSettings = useCallback<OrdersValue['saveSettings']>(
    async (changes) => {
      await api.send<void>('PUT', '/api/orders/settings', changes)
      // Until the event brings the list that goes with it.
      setList((current) => current && { ...current, ...changes })
    },
    [api],
  )

  return { list, failed, retry, reload: load, save, saveSettings }
}

export const OrdersContext = createContext<OrdersValue | null>(null)

export function useOrders(): OrdersValue {
  const value = useContext(OrdersContext)
  if (!value) throw new Error('useOrders must be used inside OrdersProvider')
  return value
}
