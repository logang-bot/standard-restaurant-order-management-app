import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'
import type { Employee } from '@/lib/access'
import { UserMenu } from './access/UserMenu'
import { BackupWarning } from './backups/BackupWarning'
import { useConnection } from './ConnectionProvider'
import { ReservationsButton } from './reservations/ReservationsButton'
import { ThemeToggle } from './ThemeToggle'

export function Header({
  version,
  actions,
}: {
  version?: string
  /** What leads elsewhere in the app. Left out during the setup. */
  actions?: {
    onManage: () => void
    onOpenBackups: () => void
    onChooseUser: (employee: Employee) => Promise<void>
    onReservations: () => void
    /** *Reservas* is what is in view. */
    inReservations: boolean
  }
}) {
  const { status } = useConnection()
  // Not while 'connecting': that is only the first moment after starting.
  const connectionLost = status === 'closed'

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b bg-card px-6 py-3">
      <div className="flex items-baseline gap-2">
        <h1 className="text-xl font-bold">{es.appName}</h1>
        {version && <span className="text-xs text-muted-foreground">{es.versionLabel(version)}</span>}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
        {actions && <BackupWarning onOpen={actions.onOpenBackups} />}
        {/* Always in the page, so screen readers announce the text when it appears.
            Empty while all is well; the margin then cancels the gap around it. */}
        <div
          role="status"
          className="flex items-center gap-2 font-semibold text-warning-text empty:-mr-4"
        >
          {connectionLost && (
            <>
              <span aria-hidden="true" className="size-2.5 rounded-full bg-warning" />
              {es.connection.lost}
            </>
          )}
        </div>
        <ThemeToggle />
        {actions && (
          <>
            <UserMenu onChoose={actions.onChooseUser} />
            <ReservationsButton isOpen={actions.inReservations} onOpen={actions.onReservations} />
            <Button variant="outline" onClick={actions.onManage}>
              {es.manage.title}
            </Button>
          </>
        )}
      </div>
    </header>
  )
}
