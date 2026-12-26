import { Button } from '@/components/ui/button'
import type { BackupInfo } from '@/lib/backups'
import { formatBytes } from '@/lib/bytes'
import { formatDateTime } from '@/lib/dates'
import { es } from '@/strings/es'

/** One backup in a list. Without `onRestore`, it can't be restored from there. */
export function BackupRow({ backup, onRestore }: { backup: BackupInfo; onRestore?: () => void }) {
  const when = formatDateTime(new Date(backup.takenAt))
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div>
        <p>
          <span className="font-semibold tabular-nums">{when}</span>
          <span className="ml-3 text-sm text-muted-foreground tabular-nums">{formatBytes(backup.sizeBytes)}</span>
          {backup.kind === 'before_restore' && (
            <span className="ml-3 rounded-sm bg-secondary px-2 py-0.5 text-sm font-semibold text-secondary-foreground">
              {es.backups.beforeRestore}
            </span>
          )}
        </p>
        {backup.restoringTakenAt && (
          <p className="text-muted-foreground">
            {es.backups.beforeRestoreNote(formatDateTime(new Date(backup.restoringTakenAt)))}
          </p>
        )}
        {backup.kind === null && (
          <p className="text-muted-foreground">{es.backups.unreadable}</p>
        )}
      </div>
      {onRestore && (
        <Button variant="outline" aria-label={es.backups.restoreBackup(when)} onClick={onRestore}>
          {es.backups.restore}
        </Button>
      )}
    </li>
  )
}
