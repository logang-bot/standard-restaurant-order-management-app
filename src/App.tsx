import { useEffect, useMemo, useState } from 'react'
import { BackupStatusProvider } from '@/components/backups/BackupStatusProvider'
import { RestoreNotice } from '@/components/backups/RestoreNotice'
import { RestoringScreen } from '@/components/backups/RestoringScreen'
import { ConnectionProvider, useConnection } from '@/components/ConnectionProvider'
import { Header } from '@/components/Header'
import { ManageArea, type ManageSection } from '@/components/manage/ManageArea'
import { MenuProvider } from '@/components/menu/MenuProvider'
import { ToastProvider } from '@/components/ui/toast'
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
  | { name: 'manage'; section: ManageSection; restore?: RestoreRequest }

function Shell() {
  const { api, reloadCount } = useConnection()
  const [version, setVersion] = useState<string>()
  const [view, setView] = useState<View>({ name: 'orders' })

  /** The only way into Manage; the manager PIN will be asked here. Without a
   *  target it stays where it is, or opens on the first section. */
  function openManage(target?: { section: 'backups'; restore?: string }) {
    setView((current) => {
      const open = current.name === 'manage' ? current : undefined
      if (!target) return open ?? { name: 'manage', section: 'items' }
      // The same request as before, unless a backup was asked for: a new one
      // opens its confirmation.
      const restore = target.restore ? { name: target.restore } : open?.restore
      return { name: 'manage', section: target.section, restore }
    })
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
        // The header already shows the backend is unreachable.
      })
    return () => {
      cancelled = true
    }
  }, [api, reloadCount])

  return (
    <div className="flex h-screen flex-col">
      <Header
        version={version}
        onManage={() => openManage()}
        onOpenBackups={() => openManage({ section: 'backups' })}
      />
      <RestoreNotice onOpenBackups={(restore) => openManage({ section: 'backups', restore })} />
      {view.name === 'orders' ? (
        <main className="flex-1" />
      ) : (
        <ManageArea
          section={view.section}
          restore={view.restore}
          onSection={(section) => setView({ ...view, section })}
          onClose={() => setView({ name: 'orders' })}
        />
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
        <MenuProvider>
          <ToastProvider>
            <Shell />
          </ToastProvider>
        </MenuProvider>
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
