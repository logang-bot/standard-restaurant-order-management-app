import { useEffect, useState, type ReactNode } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { ScreenHeading } from '@/components/manage/parts'
import { Button } from '@/components/ui/button'
import { errorMessage, errorText } from '@/lib/api'
import { useBackupStatus, useRestore, type BackupStatus, type RestoreRequest } from '@/lib/backups'
import { formatRelative } from '@/lib/dates'
import { es } from '@/strings/es'
import { BackupRow } from './BackupRow'
import { BackupSettings } from './BackupSettings'
import { RestoreDialog } from './RestoreDialog'

type Message = { kind: 'done' | 'error'; text: string }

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
      <h3 className="text-section">{title}</h3>
      {children}
    </section>
  )
}

/** Backup settings, status, and the backups that can be restored. */
export function BackupsScreen({ restore }: { restore?: RestoreRequest }) {
  const { status } = useBackupStatus()
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ScreenHeading title={es.backups.title} />
      {status && <Loaded status={status} request={restore} />}
    </div>
  )
}

function Loaded({ status, request }: { status: BackupStatus; request?: RestoreRequest }) {
  const { api } = useConnection()
  const { setStatus } = useBackupStatus()
  const { error: restoreError, restore } = useRestore()
  const [backingUp, setBackingUp] = useState(false)
  const [message, setMessage] = useState<Message>()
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

  return (
    <>
      <Section title={text.settingsTitle}>
        <BackupSettings status={status} />
      </Section>

      <Section title={text.statusTitle}>
        <dl>
          <dt className="text-sm text-muted-foreground">{text.lastSuccess}</dt>
          <dd className="font-medium tabular-nums">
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
          onConfirm={() => {
            setSelected(undefined)
            void restore(selectedBackup.name)
          }}
        />
      )}
    </>
  )
}
