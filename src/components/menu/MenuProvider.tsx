import type { ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { MenuContext, useLiveMenu } from '@/lib/menu'

/** One live menu for the whole app. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const { api, client, reloadCount } = useConnection()
  const value = useLiveMenu(api, client, reloadCount)
  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>
}
