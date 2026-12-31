import { useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useAnswer } from './answer'
import { ApiError } from './api'
import { RELOAD_ON } from './orders'
import type { Days } from './sales'

/** Shape of `/api/sales/cancelled` (see backend/src/sales/cancelled_orders.rs). */
export interface CancelledOrder {
  id: number
  businessDay: string
  /** Its number within the business day. */
  number: number
  customerName: string
  /** `null` if it was undone. */
  reason: string | null
  cancelledBy: string
}

export interface CancelledPage {
  /** The newest first. */
  orders: CancelledOrder[]
  /** There are older ones. */
  more: boolean
}

export const cancelledPath = ({ from, to }: Days, before?: number) =>
  `/api/sales/cancelled?from=${from}&to=${to}${before === undefined ? '' : `&before=${before}`}`

/** The cancelled orders of some days, kept current. `loadMore` brings the next
 *  page, and `moreFailed` is why it couldn't. */
export function useCancelledOrders(days: Days) {
  const { data: first, failed, refusal, retry } = useAnswer<CancelledPage>(cancelledPath(days), RELOAD_ON)
  const { orders, more, loadMore, moreFailed } = useNextPages(days, first)
  return { orders: first && orders, more, failed, retry, loadMore, moreFailed, refusal: refusal ?? moreFailed }
}

function useNextPages(days: Days, first: CancelledPage | undefined) {
  const { api } = useConnection()
  const [read, setRead] = useState<CancelledPage>()
  const [moreFailed, setMoreFailed] = useState<string>()
  const orders = joined(first?.orders, read?.orders)
  const show = (page: CancelledPage) => setRead({ orders: joined(orders, page.orders), more: page.more })
  const loadMore = async () => {
    setMoreFailed(undefined)
    await api.get<CancelledPage>(cancelledPath(days, orders.at(-1)?.id)).then(show, (err) => setMoreFailed(codeOf(err)))
  }
  return { orders, more: (read ?? first)?.more ?? false, loadMore, moreFailed }
}

/** Each order once. A cancelled one never stops being it, so those that were read
 *  before stay when the first page is loaded again. */
function joined(newer: CancelledOrder[] = [], older: CancelledOrder[] = []): CancelledOrder[] {
  const byId = new Map([...older, ...newer].map((order) => [order.id, order]))
  return [...byId.values()].sort((a, b) => b.id - a.id)
}

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown')
