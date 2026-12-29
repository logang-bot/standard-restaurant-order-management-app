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

/** Explains what restoring `backup` does before doing it. With `noData` there
 *  is nothing to replace, so it only says what will be needed afterwards. */
export function RestoreDialog({
  backup,
  noData = false,
  onCancel,
  onConfirm,
}: {
  backup: BackupInfo
  noData?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const when = formatDateTime(new Date(backup.takenAt))
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{es.backups.dialogTitle(when)}</DialogTitle>
          <DialogDescription asChild className="space-y-3 text-left">
            <div>
              {noData ? (
                <p>{es.backups.dialogNoData}</p>
              ) : (
                <>
                  <p>{es.backups.dialogReplace(when)}</p>
                  <p>{es.backups.dialogAccess}</p>
                  <p>{es.backups.dialogSafety}</p>
                </>
              )}
              <p>{es.backups.dialogRestart}</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant={noData ? 'default' : 'destructive'} onClick={onConfirm}>
            {es.backups.restore}
          </Button>
          <Button autoFocus variant="outline" onClick={onCancel}>
            {es.common.cancel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
