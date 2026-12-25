import type { ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { AccessContext, useLiveAccess } from '@/lib/access'

/** Who is using the app, and whether Administrar is open. One for the whole app. */
export function AccessProvider({ children }: { children: ReactNode }) {
  const { api, client, reloadCount } = useConnection()
  const value = useLiveAccess(api, client, reloadCount)
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>
}
