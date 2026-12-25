import { useBackupStatus } from '@/lib/backups'
import { es } from '@/strings/es'

/** Covers everything from confirming a restore until the app restarts. */
export function RestoringScreen() {
  const { restoring } = useBackupStatus()
  if (!restoring) return null
  return (
    <div
      role="alert"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background p-8 text-center"
    >
      <p className="text-2xl font-semibold">{es.backups.restoring}</p>
      <p className="text-muted-foreground">{es.backups.restoringHint}</p>
    </div>
  )
}
