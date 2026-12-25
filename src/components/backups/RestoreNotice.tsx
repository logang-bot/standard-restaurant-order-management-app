import { useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/lib/access'
import { ApiError, errorMessage } from '@/lib/api'
import { useBackupStatus, type BackupStatus } from '@/lib/backups'
import { formatDateTime } from '@/lib/dates'
import { es } from '@/strings/es'

/** Says which backup the data came from, until a manager accepts it. Only for
 *  managers, and for everyone while there is none. */
export function RestoreNotice({
  onOpenBackups,
}: {
  onOpenBackups: (selectBackup?: string) => void
}) {
  const { api } = useConnection()
  const { status, setStatus } = useBackupStatus()
  const [error, setError] = useState<string>()
  const { data, user, manage } = useAccess()
  const forManager = user?.role === 'manager' || manage === 'open' || data?.hasManager === false
  const notice = forManager && status?.restoreNotice
  if (!notice) return null
  const { newest } = notice
  const text = es.backups.notice

  async function dismiss() {
    setError(undefined)
    try {
      setStatus(await api.send<BackupStatus>('POST', '/api/backups/restore-notice/dismiss'))
    } catch (err) {
      setError(errorMessage(err instanceof ApiError ? err.code : 'unknown'))
    }
  }

  return (
    <section
      aria-label={text.label}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-warning bg-warning-soft px-6 py-3 text-warning-text"
    >
      <div>
        <p className="font-semibold">{text.restored(formatDateTime(new Date(notice.restoredTakenAt)))}</p>
        {newest && (
          <p>
            {(newest.kind === 'before_restore' ? text.newerBeforeRestore : text.newer)(
              formatDateTime(new Date(newest.takenAt)),
            )}
          </p>
        )}
        {error && <p role="alert" className="text-destructive-text">{error}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {newest && (
          <Button variant="outline" onClick={() => onOpenBackups(newest.name)}>
            {text.restoreNewest}
          </Button>
        )}
        <Button variant="outline" onClick={() => onOpenBackups()}>
          {text.seeBackups}
        </Button>
        <Button onClick={() => void dismiss()}>{text.keep}</Button>
      </div>
    </section>
  )
}
