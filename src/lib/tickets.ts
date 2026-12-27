import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import type { Api } from './api'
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

interface Loaded<T> {
  answer?: { path: string; data: T }
  /** The path of the last request, if it failed. */
  failed?: string
}

/** Loads `path` and loads it again on some events. While another path loads,
 *  the answer of the one before stays. */
function useAnswer<T>(path: string, reloadOn: readonly string[]) {
  const { api } = useConnection()
  const [requests] = useState(() => new Requests())
  const [loaded, setLoaded] = useState<Loaded<T>>({})
  const load = useCallback(() => ask({ api, requests, setLoaded }, path), [api, requests, path])
  useLoadOn(reloadOn, load)
  const retry = () => {
    setLoaded(({ answer }) => ({ answer }))
    load()
  }
  return { ...viewOf(loaded, path), retry }
}

interface Asking<T> {
  api: Api
  requests: Requests
  setLoaded: Dispatch<SetStateAction<Loaded<T>>>
}

function ask<T>({ api, requests, setLoaded }: Asking<T>, path: string) {
  const request = requests.start(path)
  api.get<T>(path).then(
    (data) => requests.accepts(path, request) && setLoaded({ answer: { path, data } }),
    () => requests.isLast(request) && setLoaded(({ answer }) => ({ answer, failed: path })),
  )
}

/** Decides which answers are shown. As in lib/menu.ts, one that is older than
 *  the one shown is dropped, and so is one that isn't wanted any more. */
class Requests {
  private wanted = ''
  private sent = 0
  private shown = 0

  start(path: string): number {
    this.wanted = path
    return ++this.sent
  }

  accepts(path: string, request: number): boolean {
    if (path !== this.wanted || request < this.shown) return false
    this.shown = request
    return true
  }

  isLast(request: number): boolean {
    return request === this.sent
  }
}

const viewOf = <T>({ answer, failed }: Loaded<T>, path: string) => ({
  data: answer?.data,
  failed: failed === path && answer?.path !== path,
})

/** Calls `load` at first, after a reconnection and on some events. */
function useLoadOn(events: readonly string[], load: () => void) {
  const { client, reloadCount } = useConnection()
  useEffect(load, [load, reloadCount])
  useEffect(
    () => client.onEvent(({ type }) => events.includes(type) && load()),
    [client, events, load],
  )
}
