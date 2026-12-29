import { useState, type FormEvent } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAccess } from '@/lib/access'
import { ApiError, Cancelled, errorMessage } from '@/lib/api'
import { useBackupStatus, type BackupStatus } from '@/lib/backups'
import { es } from '@/strings/es'
import { FolderField } from './FolderField'

/** The backend checks the same range (backend/src/settings.rs). */
const MIN_DAYS = 2
const MAX_DAYS = 365

function validDays(keepDays: string) {
  const days = Number(keepDays)
  return Number.isInteger(days) && days >= MIN_DAYS && days <= MAX_DAYS
}

/** What went wrong, and next to what it is shown. */
interface FormError {
  at: 'folder' | 'days' | 'form'
  text: string
}

interface Draft {
  folder: string
  keepDays: string
}

/** The folder and the days to keep: read-only until *Cambiar*. */
export function BackupSettings({ status }: { status: BackupStatus }) {
  const { api } = useConnection()
  const { setStatus } = useBackupStatus()
  const { approve } = useAccess()
  const [draft, setDraft] = useState<Draft>()
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<FormError>()
  const text = es.backups

  function startEditing() {
    setDraft({ folder: status.folder ?? '', keepDays: String(status.keepDays) })
    setSaved(false)
    setError(undefined)
  }

  async function save({ folder, keepDays }: Draft) {
    setConfirming(false)
    setSaving(true)
    setError(undefined)
    try {
      setStatus(
        await approve((pin) =>
          api.send<BackupStatus>(
            'PUT',
            '/api/backups/settings',
            { folder, keepDays: Number(keepDays) },
            pin,
          ),
        ),
      )
      setDraft(undefined)
      setSaved(true)
    } catch (err) {
      if (err instanceof Cancelled) return
      const code = err instanceof ApiError ? err.code : 'unknown'
      setError(
        code === 'bad_request'
          ? { at: 'days', text: text.keepDaysInvalid }
          : { at: code.startsWith('backup_folder_') ? 'folder' : 'form', text: errorMessage(code) },
      )
    } finally {
      setSaving(false)
    }
  }

  function submit(event: FormEvent, current: Draft) {
    event.preventDefault()
    if (!validDays(current.keepDays)) setError({ at: 'days', text: text.keepDaysInvalid })
    else if (Number(current.keepDays) < status.keepDays) setConfirming(true)
    else void save(current)
  }

  if (!draft) {
    return (
      <div className="space-y-4">
        <dl className="space-y-6">
          <div>
            <dt className="text-sm text-muted-foreground">{text.folder}</dt>
            <dd className="font-medium break-all">{status.folder ?? text.noFolder}</dd>
            {status.folder && !status.folderReachable && (
              <dd className="measure mt-1 text-destructive-text">{text.folderUnreachable}</dd>
            )}
            <dd className="mt-1 measure text-muted-foreground">{text.folderHint}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{text.keepDays}</dt>
            <dd className="font-medium tabular-nums">{text.days(status.keepDays)}</dd>
          </div>
        </dl>
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={startEditing}>
            {es.common.change}
          </Button>
          {saved && <p role="status" className="text-success-text">{text.saved}</p>}
        </div>
      </div>
    )
  }

  return (
    <form noValidate className="space-y-6" onSubmit={(event) => submit(event, draft)}>
      <FolderField
        folder={draft.folder}
        error={error?.at === 'folder' ? error.text : undefined}
        onChange={(folder) => {
          setDraft({ ...draft, folder })
          setError(undefined)
        }}
      />
      <div className="space-y-2">
        <Label htmlFor="backup-days">{text.keepDays}</Label>
        <Input
          id="backup-days"
          type="number"
          min={MIN_DAYS}
          max={MAX_DAYS}
          aria-invalid={error?.at === 'days'}
          aria-describedby="backup-days-range"
          className="w-28 tabular-nums"
          value={draft.keepDays}
          onChange={(event) => {
            setDraft({ ...draft, keepDays: event.target.value })
            setError(undefined)
          }}
        />
        {error?.at === 'days' ? (
          <p id="backup-days-range" role="alert" className="text-destructive-text">
            {error.text}
          </p>
        ) : (
          <p id="backup-days-range" className="text-muted-foreground">
            {text.keepDaysRange}
          </p>
        )}
      </div>
      {error?.at === 'form' && (
        <p role="alert" className="measure text-destructive-text">
          {error.text}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {es.common.save}
        </Button>
        <Button type="button" variant="outline" disabled={saving} onClick={() => setDraft(undefined)}>
          {es.common.cancel}
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{text.lowerDaysTitle}</DialogTitle>
            <DialogDescription>{text.lowerDaysText(Number(draft.keepDays))}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => void save(draft)}>
              {es.common.save}
            </Button>
            <Button autoFocus type="button" variant="outline" onClick={() => setConfirming(false)}>
              {es.common.cancel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  )
}
