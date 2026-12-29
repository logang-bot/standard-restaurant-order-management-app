import { useState } from 'react'
import { useHighlight } from '@/components/manage/parts'
import { orderLabel, useOrders, type Order, type OrderList } from '@/lib/orders'
import { queueOf } from '@/lib/queue'
import { es } from '@/strings/es'
import { ORDER_ROW } from './TodaysOrders'
import { useOrderSearch, type OrderSearch } from './useOrderSearch'

export type QueueView = ReturnType<typeof useQueueView>

/** What *Pedidos de hoy* shows: the queue, or what is searched in it, and the
 *  order that is marked so the eye finds it. */
export function useQueueView() {
  const { list } = useOrders()
  const [query, setQuery] = useState('')
  const search = useOrderSearch(query)
  const { seek, ...marked } = useMarked(search)
  const known = useKnownOrders(search)
  const post = usePost(search)

  function find(next: string) {
    seek(undefined)
    setQuery(next)
  }

  /** Marks an order. One that already left the queue is searched first. */
  function show(order: Order) {
    const inQueue = list && isInQueue(order, list)
    setQuery(inQueue ? '' : es.orders.today.number(order.number))
    if (inQueue) marked.highlight(order.id)
    else seek(order)
  }

  return { query, search, find, show, ...marked, ...known, post }
}

/** The order that is marked for a moment, and the one that will be as soon as the
 *  search finds it. */
function useMarked({ results }: OrderSearch) {
  const [highlighted, highlight] = useHighlight(ORDER_ROW)
  const [sought, seek] = useState<Order>()
  if (sought && results?.orders.some((order) => order.id === sought.id)) {
    seek(undefined)
    highlight(sought.id)
  }
  return { highlighted, highlight, seek }
}

function isInQueue(order: Order, list: OrderList) {
  const { active, finished } = queueOf(list, new Date())
  return [...active, ...finished].some(({ id }) => id === order.id)
}

/** The orders of today and the ones that were found, as they are by now. */
function useKnownOrders({ results, reload: searchAgain }: OrderSearch) {
  const { list, reload } = useOrders()
  const todaysAndFound = [...(list?.orders ?? []), ...(results?.orders ?? [])]
  return {
    current: (order: Order) => todaysAndFound.find(({ id }) => id === order.id) ?? order,
    labelOf: (order: Order) => orderLabel(order, list?.businessDay),
    reload() {
      reload()
      searchAgain()
    },
  }
}

/** Sends a change of an order, and shows it wherever it is. */
function usePost({ show }: OrderSearch) {
  const { save } = useOrders()
  return async (order: Order, action: string, body: unknown) => {
    const saved = await save('POST', `/api/orders/${order.id}/${action}`, body)
    show(saved)
    return saved
  }
}
