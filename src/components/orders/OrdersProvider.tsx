import type { ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { OrdersContext, useLiveOrders } from '@/lib/orders'

/** One live list of today's orders for the whole app. */
export function OrdersProvider({ children }: { children: ReactNode }) {
  const { api, client, reloadCount } = useConnection()
  const value = useLiveOrders(api, client, reloadCount)
  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
}
