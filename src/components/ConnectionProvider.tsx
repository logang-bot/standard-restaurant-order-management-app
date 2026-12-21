import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Api } from '@/lib/api'
import type { ConnectionStatus, EventClient } from '@/lib/events'

interface ConnectionContextValue {
  api: Api
  client: EventClient
  status: ConnectionStatus
  /** Increases whenever shown data must be reloaded (resync, reconnect). */
  reloadCount: number
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null)

/** Owns the event channel for the app and shares its status. */
export function ConnectionProvider({
  api,
  client,
  children,
}: {
  api: Api
  client: EventClient
  children: ReactNode
}) {
  const [status, setStatus] = useState<ConnectionStatus>(client.status)
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    const offStatus = client.onStatus(setStatus)
    const offReload = client.onReloadNeeded(() => setReloadCount((n) => n + 1))
    client.start()
    return () => {
      offStatus()
      offReload()
      client.stop()
    }
  }, [client])

  return (
    <ConnectionContext.Provider value={{ api, client, status, reloadCount }}>
      {children}
    </ConnectionContext.Provider>
  )
}

export function useConnection(): ConnectionContextValue {
  const value = useContext(ConnectionContext)
  if (!value) throw new Error('useConnection must be used inside ConnectionProvider')
  return value
}
