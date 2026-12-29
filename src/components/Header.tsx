import { SlidersHorizontalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'
import type { Employee } from '@/lib/access'
import { UserMenu } from './access/UserMenu'
import { BackupWarning } from './backups/BackupWarning'
import { useConnection } from './ConnectionProvider'
import { ReservationsButton } from './reservations/ReservationsButton'
import { ThemeToggle } from './ThemeToggle'

/** What leads elsewhere in the app. */
interface HeaderActions {
  onManage: () => void
  onOpenBackups: () => void
  onChooseUser: (employee: Employee) => Promise<void>
  onReservations: () => void
  /** *Reservas* is what is in view. */
  inReservations: boolean
}

/** Who is working at the left, the title in the middle and where to go at the
 *  right, in that order for Tab too. */
export function Header({
  version,
  actions,
}: {
  version?: string
  /** Left out during the setup. */
  actions?: HeaderActions
}) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-4 border-b border-soft-edge bg-wash px-6 py-3 lg:gap-x-6">
      <div className="max-2xl:contents 2xl:flex 2xl:flex-wrap 2xl:items-center 2xl:gap-x-3 2xl:gap-y-2">
        <div className="flex items-center gap-2 max-2xl:col-start-1 max-2xl:row-start-1 lg:gap-3">
          <ThemeToggle />
          {actions && <UserMenu onChoose={actions.onChooseUser} />}
        </div>
        <Warnings onOpenBackups={actions?.onOpenBackups} />
      </div>
      <div className="col-start-2 row-start-1 flex items-baseline gap-2">
        <h1 className="text-xl tracking-[0.34em] lg:text-brand">{es.appName}</h1>
        {version && <span className="text-xs text-muted-foreground">{es.versionLabel(version)}</span>}
      </div>
      {actions && (
        <div className="col-start-3 row-start-1 flex items-center gap-3 justify-self-end">
          <ReservationsButton isOpen={actions.inReservations} onOpen={actions.onReservations} />
          <Button
            variant="outline"
            className="text-note tracking-[0.14em] uppercase"
            onClick={actions.onManage}
          >
            <SlidersHorizontalIcon aria-hidden="true" className="size-4.5" />
            {es.manage.title}
          </Button>
        </div>
      )}
    </header>
  )
}

/** What is wrong, next to who is working. In a window where it doesn't fit there,
 *  on a row of its own. */
function Warnings({ onOpenBackups }: { onOpenBackups?: () => void }) {
  const { status } = useConnection()
  // Not while 'connecting': that is only the first moment after starting.
  const connectionLost = status === 'closed'
  return (
    <div className="flex flex-wrap items-center gap-x-4 max-2xl:col-span-full max-2xl:row-start-2 max-2xl:*:not-empty:mt-2 2xl:gap-y-2">
      {onOpenBackups && <BackupWarning onOpen={onOpenBackups} />}
      {/* Always in the page, so screen readers announce the text when it appears. */}
      <div role="status" className="flex items-center gap-2 font-medium text-warning-text">
        {connectionLost && (
          <>
            <span aria-hidden="true" className="size-2.5 rounded-full bg-warning" />
            {es.connection.lost}
          </>
        )}
      </div>
    </div>
  )
}
