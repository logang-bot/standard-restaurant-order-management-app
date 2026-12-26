import { FolderField } from '@/components/backups/FolderField'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/form'
import { newestWithData, type BackupStatus } from '@/lib/backups'
import { formatDateTime } from '@/lib/dates'
import { es } from '@/strings/es'
import { Step, StepActions } from './Step'
import { useFolderForm } from './useFolderForm'

/** Where the backups go. Says so when the folder already holds older data. */
export function FolderStep({
  number,
  status,
  hasData,
  allowSaving,
  onRestore,
  onBack,
  onNext,
}: {
  number?: number
  status: BackupStatus
  hasData: boolean
  allowSaving: () => Promise<void>
  /** Restore this backup instead. */
  onRestore: (name: string) => void
  onBack?: () => void
  onNext: () => void
}) {
  const { form, errors, saving, folder, setFolder, submit } = useFolderForm(allowSaving)
  const text = es.setup
  const olderIn = ({ backups }: BackupStatus) => (hasData ? undefined : newestWithData(backups))
  // Only known about the saved folder, not one still being typed.
  const older = folder === status.folder ? olderIn(status) : undefined

  return (
    <Step title={text.folderTitle} text={text.folderText} number={number}>
      <form
        ref={form}
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          if (older) return onNext()
          submit(text.folderMissing, (next) => {
            if (!olderIn(next)) onNext()
          })
        }}
      >
        <FolderField folder={folder} error={errors.folder} onChange={setFolder} />
        {older && (
          <div
            role="status"
            className="space-y-4 rounded-md border border-warning bg-warning-soft p-4 text-warning-text"
          >
            <p className="font-semibold">{text.older(formatDateTime(new Date(older.takenAt)))}</p>
            <p>{text.olderHint}</p>
            <Button type="button" onClick={() => onRestore(older.name)}>
              {text.restoreOlder}
            </Button>
          </div>
        )}
        {errors.form && <FieldError>{errors.form}</FieldError>}
        <StepActions onBack={onBack}>
          {!(status.folder && status.folderReachable) && (
            <Button type="button" variant="outline" disabled={saving} onClick={onNext}>
              {text.later}
            </Button>
          )}
          <Button
            type="submit"
            variant={older ? 'outline' : 'default'}
            disabled={saving}
            aria-busy={saving}
          >
            {older ? text.skipOlder : text.continue}
          </Button>
        </StepActions>
      </form>
    </Step>
  )
}
