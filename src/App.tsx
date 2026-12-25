import { useEffect, useMemo, useState } from 'react'
import { BackupStatusProvider } from '@/components/backups/BackupStatusProvider'
import { RestoreNotice } from '@/components/backups/RestoreNotice'
import { RestoringScreen } from '@/components/backups/RestoringScreen'
import { ConnectionProvider, useConnection } from '@/components/ConnectionProvider'
import { Header } from '@/components/Header'
import { ManageArea } from '@/components/manage/ManageArea'
import type { RestoreRequest } from '@/lib/backups'
import { StartupError } from '@/components/StartupError'
import { createApi } from '@/lib/api'
import { eventsUrl, readBackendInfo, type BackendInfo } from '@/lib/backend'
import { EventClient, type SocketLike } from '@/lib/events'

interface Health {
  status: string
  appVersion: string
  schemaVersion: number
}

type View =
  | { name: 'orders' }
  | { name: 'manage'; section: 'backups'; restore?: RestoreRequest }

function Shell() {
  const { api, reloadCount } = useConnection()
  const [version, setVersion] = useState<string>()
  const [view, setView] = useState<View>({ name: 'orders' })

  /** The only way into Manage; the manager PIN will be asked here. */
  function openManage(selectBackup?: string) {
    const restore = selectBackup ? { name: selectBackup } : undefined
    // Already open: stay as it is, so nothing being edited is lost.
    setView((current) =>
      current.name === 'manage' && !restore
        ? current
        : { name: 'manage', section: 'backups', restore },
    )
  }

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
      <Header version={version} onManage={() => openManage()} />
      <RestoreNotice onOpenBackups={openManage} />
      {view.name === 'orders' ? (
        <main className="flex-1" />
      ) : (
        <ManageArea restore={view.restore} onClose={() => setView({ name: 'orders' })} />
      )}
      <RestoringScreen />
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
      <BackupStatusProvider>
        <Shell />
      </BackupStatusProvider>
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
