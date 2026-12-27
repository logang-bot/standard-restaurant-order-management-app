import { useEffect, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import type { Draft } from '@/lib/draft'
import { useOrders, type Order } from '@/lib/orders'

/** The order that a draft changes, as it is by now. `undefined` while nothing
 *  newer than the draft is known. */
export function useEdited({ key, editing }: Draft): Order | undefined {
  const { api } = useConnection()
  const { list } = useOrders()
  /** With the draft it was asked for: a later edit of the same order begins
   *  with something newer. */
  const [read, setRead] = useState<{ key: string; order: Order }>()
  const id = editing?.id
  const listed = list?.orders.find((order) => order.id === id)
  // One of another day, which a search found, isn't in the list.
  const missing = !!list && id !== undefined && !listed

  // Every change of an order brings a new list, and so does a reconnection.
  useEffect(() => {
    if (!missing) return
    let isLast = true
    api
      .get<Order>(`/api/orders/${id}`)
      .then((order) => {
        if (isLast) setRead({ key, order })
      })
      // The backend checks it again when it is saved.
      .catch(() => undefined)
    return () => {
      isLast = false
    }
  }, [api, key, id, missing, list])

  return listed ?? (read?.key === key ? read.order : undefined)
}
