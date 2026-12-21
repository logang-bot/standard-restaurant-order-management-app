import { useEffect, useMemo, useState } from 'react'
import { ConnectionProvider, useConnection } from '@/components/ConnectionProvider'
import { Header } from '@/components/Header'
import { StartupError } from '@/components/StartupError'
import { createApi } from '@/lib/api'
import { eventsUrl, readBackendInfo, type BackendInfo } from '@/lib/backend'
import { EventClient, type SocketLike } from '@/lib/events'

interface Health {
  status: string
  appVersion: string
  schemaVersion: number
}

function Shell() {
  const { api, reloadCount } = useConnection()
  const [version, setVersion] = useState<string>()

  // Reloaded after resync/reconnect, the pattern every data view follows.
  useEffect(() => {
    let cancelled = false
    api
      .get<Health>('/api/health')
      .then((health) => {
        if (!cancelled) setVersion(health.appVersion)
      })
      .catch(() => {
        // The connection indicator already shows the backend is unreachable.
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadCount])

  return (
    <div className="flex min-h-screen flex-col">
      <Header version={version} />
      <main className="flex-1" />
    </div>
  )
}

function ConnectedApp({
  baseUrl,
  token,
  createSocket,
}: {
  baseUrl: string
  token: string
  createSocket?: (url: string) => SocketLike
}) {
  const api = useMemo(() => createApi(baseUrl, token), [baseUrl, token])
  const client = useMemo(
    () => new EventClient({ url: eventsUrl(baseUrl, token), createSocket }),
    [baseUrl, token, createSocket],
  )
  return (
    <ConnectionProvider api={api} client={client}>
      <Shell />
    </ConnectionProvider>
  )
}

export default function App({
  info = readBackendInfo(),
  createSocket,
}: {
  info?: BackendInfo
  createSocket?: (url: string) => SocketLike
}) {
  if (info.kind === 'startupError') return <StartupError code={info.code} />
  return <ConnectedApp baseUrl={info.baseUrl} token={info.token} createSocket={createSocket} />
}
