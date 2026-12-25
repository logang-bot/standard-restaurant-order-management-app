import { useEffect, useState, type ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { Button } from '@/components/ui/button'
import { ApiError, errorMessage } from '@/lib/api'
import { useBackupStatus, type BackupInfo, type BackupStatus, type RestoreRequest } from '@/lib/backups'
import { formatBytes } from '@/lib/bytes'
import { formatDateTime, formatRelative } from '@/lib/dates'
import { es } from '@/strings/es'
import { BackupSettings } from './BackupSettings'
import { RestoreDialog } from './RestoreDialog'

type Message = { kind: 'done' | 'error'; text: string }

const errorText = (err: unknown) => errorMessage(err instanceof ApiError ? err.code : 'unknown')

/** Re-renders every minute, so "hace 3 min" stays true. */
function useMinuteTick() {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(timer)
  }, [])
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-6 shadow-sm">
      <h3 className="text-lg font-bold">{title}</h3>
      {children}
    </section>
  )
}

function BackupRow({ backup, onRestore }: { backup: BackupInfo; onRestore: () => void }) {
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
      <Button variant="outline" aria-label={es.backups.restoreBackup(when)} onClick={onRestore}>
        {es.backups.restore}
      </Button>
    </li>
  )
}

/** Backup settings, status, and the backups that can be restored. */
export function BackupsScreen({ restore }: { restore?: RestoreRequest }) {
  const { status } = useBackupStatus()
  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold">{es.backups.title}</h2>
      {status && <Loaded status={status} request={restore} />}
    </div>
  )
}

function Loaded({ status, request }: { status: BackupStatus; request?: RestoreRequest }) {
  const { api } = useConnection()
  const { setStatus, setRestoring } = useBackupStatus()
  const [backingUp, setBackingUp] = useState(false)
  const [message, setMessage] = useState<Message>()
  const [restoreError, setRestoreError] = useState<string>()
  /** Name of the backup whose confirmation is open. */
  const [selected, setSelected] = useState(request?.name)
  const [handledRequest, setHandledRequest] = useState(request)
  // A new request while the screen is open only opens the confirmation.
  if (request !== handledRequest) {
    setHandledRequest(request)
    if (request) setSelected(request.name)
  }
  useMinuteTick()
  const text = es.backups
  const selectedBackup = status.backups.find((backup) => backup.name === selected)

  async function backUpNow() {
    setBackingUp(true)
    setMessage(undefined)
    try {
      const taken = await api.send<{ status: BackupStatus }>('POST', '/api/backups')
      setStatus(taken.status)
      setMessage({ kind: 'done', text: text.backupDone })
    } catch (err) {
      setMessage({ kind: 'error', text: errorText(err) })
    } finally {
      setBackingUp(false)
    }
  }

  async function restore(name: string) {
    setSelected(undefined)
    setRestoreError(undefined)
    setRestoring(true)
    try {
      await api.send('POST', `/api/backups/${encodeURIComponent(name)}/restore`)
      // Stays on "Restaurando…" until the app restarts.
    } catch (err) {
      setRestoring(false)
      setRestoreError(errorText(err))
    }
  }

  return (
    <>
      <Section title={text.settingsTitle}>
        <BackupSettings status={status} />
      </Section>

      <Section title={text.statusTitle}>
        <dl>
          <dt className="text-sm text-muted-foreground">{text.lastSuccess}</dt>
          <dd className="font-semibold tabular-nums">
            {status.lastSuccessAt ? formatRelative(new Date(status.lastSuccessAt)) : text.never}
          </dd>
        </dl>
        {/* The message of a backup that just failed already says this. */}
        {status.lastError && message?.kind !== 'error' && (
          <div className="measure text-destructive-text">
            <p>{text.lastError(formatRelative(new Date(status.lastError.at)))}</p>
            <p>{errorMessage(status.lastError.code)}</p>
          </div>
        )}
        <div className="flex items-center gap-4">
          <Button disabled={backingUp} aria-busy={backingUp} onClick={() => void backUpNow()}>
            {backingUp ? text.backingUp : text.backupNow}
          </Button>
          {message && (
            <p
              role={message.kind === 'done' ? 'status' : 'alert'}
              className={message.kind === 'error' ? 'measure text-destructive-text' : 'text-success-text'}
            >
              {message.text}
            </p>
          )}
        </div>
      </Section>

      <Section title={text.listTitle}>
        <p className="measure text-muted-foreground">{text.restoreHint}</p>
        {restoreError && (
          <p role="alert" className="measure text-destructive-text">
            {restoreError}
          </p>
        )}
        {status.backups.length > 0 ? (
          <ul aria-label={text.listTitle} className="divide-y">
            {status.backups.map((backup) => (
              <BackupRow
                key={backup.name}
                backup={backup}
                onRestore={() => setSelected(backup.name)}
              />
            ))}
          </ul>
        ) : (
          // An unreachable folder is reported next to its name.
          (status.folderReachable || !status.folder) && (
            <p>{status.folder ? text.empty : text.emptyNoFolder}</p>
          )
        )}
      </Section>

      {selectedBackup && (
        <RestoreDialog
          backup={selectedBackup}
          onCancel={() => setSelected(undefined)}
          onConfirm={() => void restore(selectedBackup.name)}
        />
      )}
    </>
  )
}
