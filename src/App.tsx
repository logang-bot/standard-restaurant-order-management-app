import { useEffect, useMemo, useState } from 'react'
import { AccessProvider } from '@/components/access/AccessProvider'
import { HiddenScreen } from '@/components/access/HiddenScreen'
import { ApprovalPad, EmployeePad, ManagerPad } from '@/components/access/pads'
import { RecoveryCodeDialog } from '@/components/access/RecoveryCodeDialog'
import { WhoIsWorking } from '@/components/access/WhoIsWorking'
import { BackupStatusProvider } from '@/components/backups/BackupStatusProvider'
import { RestoreNotice } from '@/components/backups/RestoreNotice'
import { RestoringScreen } from '@/components/backups/RestoringScreen'
import { ConnectionProvider, useConnection } from '@/components/ConnectionProvider'
import { Header } from '@/components/Header'
import { ManageArea } from '@/components/manage/ManageArea'
import type { ManageSection } from '@/components/manage/ManageNav'
import { SetupScreen } from '@/components/setup/SetupScreen'
import { MenuProvider } from '@/components/menu/MenuProvider'
import { OrdersProvider } from '@/components/orders/OrdersProvider'
import { DraftProvider, useDraft } from '@/components/orders/DraftProvider'
import { OrderView } from '@/components/orders/OrderView'
import { ReservationsView } from '@/components/reservations/ReservationsView'
import { ToastProvider, useToast } from '@/components/ui/toast'
import { isCode, useAccess, type Employee } from '@/lib/access'
import type { RestoreRequest } from '@/lib/backups'
import { newDraft } from '@/lib/draft'
import { StartupError } from '@/components/StartupError'
import { createApi, errorText } from '@/lib/api'
import { eventsUrl, readBackendInfo, type BackendInfo } from '@/lib/backend'
import { EventClient, type SocketLike } from '@/lib/events'

interface Health {
  status: string
  appVersion: string
  schemaVersion: number
}

/** What to open in Administrar. Without one, it stays where it was, or opens on
 *  the first section. */
interface Target {
  section: 'backups' | 'tables'
  restore?: string
}

/** The pad on screen, and the current user when it was opened. It belongs to
 *  that moment: once the app locks or someone else signs in, it's gone. */
type Pad = { userId: number | undefined } & (
  | { for: 'manage'; target?: Target }
  | { for: 'signIn'; employee: Employee }
)

function Shell() {
  const { api, reloadCount } = useConnection()
  const [version, setVersion] = useState<string>()
  const { showError } = useToast()
  const access = useAccess()
  const { data, user, manage } = access
  /** Where Administrar is. Only matters while it isn't closed. */
  const [place, setPlace] = useState<{ section: ManageSection; restore?: RestoreRequest }>({
    section: 'items',
  })
  /** What is in view while Administrar is closed. */
  const [view, setView] = useState<'orders' | 'reservations'>('orders')
  const { dispatch } = useDraft()
  const [openedPad, setPad] = useState<Pad>()
  const pad = openedPad?.userId === user?.id ? openedPad : undefined
  if (openedPad && !pad) setPad(undefined)

  // Administrar keeps its own pad when only it locked, also with nobody signed in.
  const asking =
    (manage === 'closed' || (manage === 'locked' && access.appLocked)) &&
    (data ? !user && data.employees.some((employee) => employee.active) : access.failed)

  function goTo(target?: Target) {
    setPad(undefined)
    setView('orders')
    setPlace((current) => {
      const open = manage === 'closed' ? undefined : current
      if (!target) return open ?? { section: 'items' }
      // The same request as before, unless a backup was asked for: a new one
      // opens its confirmation.
      const restore = target.restore ? { name: target.restore } : open?.restore
      return { section: target.section, restore }
    })
  }

  function openReservations() {
    access.closeManage()
    setView('reservations')
  }

  /** An order that was half made is set aside, and comes back after this one. */
  function startOrder(customerName: string) {
    dispatch({ type: 'open', draft: { ...newDraft(), customerName } })
    setView('orders')
  }

  /** The only way into Administrar. Asks for the manager PIN, except in the
   *  PIN-free mode. */
  async function openManage(target?: Target) {
    if (manage === 'open') return goTo(target)
    const askPin = () => setPad({ for: 'manage', target, userId: user?.id })
    if (data && !data.pinFree) return askPin()
    // While the employees haven't loaded, only the backend knows.
    try {
      const enter = await access.openManage()
      if (!data) access.retry()
      enter()
      goTo(target)
    } catch (err) {
      if (isCode(err, 'pin_required')) askPin()
      else showError(errorText(err))
    }
  }

  /** Switches user. Asks for their PIN while PIN login is on. */
  async function chooseUser(employee: Employee) {
    const askPin = () => setPad({ for: 'signIn', employee, userId: user?.id })
    if (data?.requirePin) return askPin()
    try {
      const enter = await access.signIn(employee.id)
      enter()
    } catch (err) {
      if (!isCode(err, 'pin_required')) throw err
      askPin()
    }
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

  if (data?.hasManager === false) {
    return (
      <div className="flex h-screen flex-col">
        <Header version={version} />
        <SetupScreen />
        <RecoveryCodeDialog />
        <RestoringScreen />
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col">
      <Header
        version={version}
        actions={{
          onManage: () => void openManage(),
          onOpenBackups: () => void openManage({ section: 'backups' }),
          onChooseUser: chooseUser,
          onReservations: openReservations,
          inReservations: manage === 'closed' && view === 'reservations',
        }}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <RestoreNotice onOpenBackups={(restore) => void openManage({ section: 'backups', restore })} />
        {manage === 'closed' && view === 'orders' && <OrderView />}
        {manage === 'closed' && view === 'reservations' && (
          <ReservationsView
            onClose={() => setView('orders')}
            onOpenTables={() => void openManage({ section: 'tables' })}
            onStartOrder={startOrder}
          />
        )}
        {manage !== 'closed' && (
          <ManageArea
            section={place.section}
            restore={place.restore}
            onSection={(section) => setPlace({ ...place, section })}
            onClose={access.closeManage}
          />
        )}
        {/* Under the messages, which can still be about what was being done. */}
        {asking && <div aria-hidden="true" data-entry className="absolute inset-0 z-30 bg-entry" />}
      </div>
      <RecoveryCodeDialog />
      {asking && (
        <WhoIsWorking onChoose={chooseUser} onManage={() => void openManage()} />
      )}
      {(pad?.for === 'manage' || (manage === 'locked' && !asking)) && (
        <ManagerPad
          onOpened={() => goTo(pad?.for === 'manage' ? pad.target : undefined)}
          // From the question it goes back there. Otherwise it leaves Administrar.
          onCancel={() => {
            setPad(undefined)
            if (!asking) access.closeManage()
          }}
        />
      )}
      {pad?.for === 'signIn' && (
        <EmployeePad
          employee={pad.employee}
          onSignedIn={() => setPad(undefined)}
          onCancel={() => setPad(undefined)}
        />
      )}
      {access.approval && <ApprovalPad approval={access.approval} />}
      {access.hidden && <HiddenScreen onShow={access.showScreen} />}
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
      <AccessProvider>
        <BackupStatusProvider>
          <MenuProvider>
            <OrdersProvider>
              <ToastProvider>
                <DraftProvider>
                  <Shell />
                </DraftProvider>
              </ToastProvider>
            </OrdersProvider>
          </MenuProvider>
        </BackupStatusProvider>
      </AccessProvider>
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
