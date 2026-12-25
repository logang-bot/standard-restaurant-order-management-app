import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { BackupWarning } from './backups/BackupWarning'
import { useConnection } from './ConnectionProvider'

export function Header({ version, onManage }: { version?: string; onManage: () => void }) {
  const { status } = useConnection()
  const connected = status === 'open'

  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <div className="flex items-baseline gap-2">
        <h1 className="text-lg font-semibold">{es.appName}</h1>
        {version && <span className="text-xs text-muted-foreground">{es.versionLabel(version)}</span>}
      </div>
      <div className="flex items-center gap-4">
        <BackupWarning onOpen={onManage} />
        <div role="status" aria-live="polite" className="flex items-center gap-2 text-sm">
          <span
            aria-hidden="true"
            data-testid="connection-dot"
            className={cn(
              'size-2.5 rounded-full motion-safe:transition-colors motion-safe:duration-300',
              connected ? 'bg-emerald-500' : 'bg-amber-500',
            )}
          />
          <span>{connected ? es.connection.connected : es.connection.reconnecting}</span>
        </div>
        <Button variant="outline" onClick={onManage}>
          {es.manage.title}
        </Button>
      </div>
    </header>
  )
}
