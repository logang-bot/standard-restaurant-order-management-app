import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { BackupInfo } from '@/lib/backups'
import { formatDateTime } from '@/lib/dates'
import { es } from '@/strings/es'

/** Explains what restoring `backup` does before doing it. */
export function RestoreDialog({
  backup,
  onCancel,
  onConfirm,
}: {
  backup: BackupInfo
  onCancel: () => void
  onConfirm: () => void
}) {
  const when = formatDateTime(new Date(backup.takenAt))
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="leading-snug">{es.backups.dialogTitle(when)}</DialogTitle>
          <DialogDescription asChild className="space-y-3 text-base text-foreground">
            <div>
              <p>{es.backups.dialogReplace(when)}</p>
              <p>{es.backups.dialogSafety}</p>
              <p>{es.backups.dialogRestart}</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {es.common.cancel}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {es.backups.restore}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
