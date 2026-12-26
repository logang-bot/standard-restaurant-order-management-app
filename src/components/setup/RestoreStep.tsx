import { useState } from 'react'
import { BackupRow } from '@/components/backups/BackupRow'
import { FolderField } from '@/components/backups/FolderField'
import { RestoreDialog } from '@/components/backups/RestoreDialog'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/form'
import { newestWithData, useRestore, type BackupStatus } from '@/lib/backups'
import { formatDateTime } from '@/lib/dates'
import { es } from '@/strings/es'
import { Step, StepActions } from './Step'
import { useFolderForm } from './useFolderForm'

/** Finds the backups of another laptop and restores one. */
export function RestoreStep({
  status,
  confirm,
  allowSaving,
  onBack,
  onFresh,
}: {
  status: BackupStatus
  /** The backup to ask about right away. */
  confirm?: string
  allowSaving: () => Promise<void>
  onBack: () => void
  onFresh: () => void
}) {
  const { error, restore } = useRestore()
  const [view, setView] = useState<'search' | 'newest' | 'all'>(
    status.folder && status.folderReachable ? 'newest' : 'search',
  )
  /** Name of the backup whose confirmation is open. */
  const [selected, setSelected] = useState(confirm)
  const text = es.setup
  const newest = newestWithData(status.backups)
  const selectedBackup = status.backups.find((backup) => backup.name === selected)

  const otherFolder = (
    <Button variant="outline" onClick={() => setView('search')}>
      {text.otherFolder}
    </Button>
  )

  if (view === 'search') {
    return (
      <Search
        status={status}
        allowSaving={allowSaving}
        onBack={onBack}
        onFound={() => setView('newest')}
      />
    )
  }
  if (!newest) {
    return (
      <Step key="nothing" title={text.nothingTitle} text={text.nothingText}>
        <StepActions onBack={onBack}>
          <Button variant="outline" onClick={onFresh}>
            {text.fresh}
          </Button>
          <Button onClick={() => setView('search')}>{text.otherFolder}</Button>
        </StepActions>
      </Step>
    )
  }
  return (
    <>
      {view === 'newest' ? (
        <Step
          key="newest"
          title={text.foundTitle}
          text={text.found(formatDateTime(new Date(newest.takenAt)))}
        >
          {error && <FieldError>{error}</FieldError>}
          <Button size="lg" onClick={() => setSelected(newest.name)}>
            {text.restoreFound}
          </Button>
          <StepActions onBack={onBack}>
            {otherFolder}
            <Button variant="outline" onClick={() => setView('all')}>
              {text.otherCopy}
            </Button>
          </StepActions>
        </Step>
      ) : (
        <Step key="all" title={text.listTitle}>
          {error && <FieldError>{error}</FieldError>}
          <ul aria-label={es.backups.listTitle} className="divide-y">
            {status.backups
              .filter((backup) => !backup.sourceEmpty)
              .map((backup) => (
                <BackupRow
                  key={backup.name}
                  backup={backup}
                  onRestore={backup.kind === null ? undefined : () => setSelected(backup.name)}
                />
              ))}
          </ul>
          <StepActions onBack={() => setView('newest')}>{otherFolder}</StepActions>
        </Step>
      )}
      {selectedBackup && (
        <RestoreDialog
          noData
          backup={selectedBackup}
          onCancel={() => setSelected(undefined)}
          onConfirm={() => {
            setSelected(undefined)
            void restore(selectedBackup.name, allowSaving)
          }}
        />
      )}
    </>
  )
}

function Search({
  status,
  allowSaving,
  onBack,
  onFound,
}: {
  status: BackupStatus
  allowSaving: () => Promise<void>
  onBack: () => void
  onFound: () => void
}) {
  const { form, errors, saving, folder, setFolder, submit } = useFolderForm(allowSaving)
  const text = es.setup
  const unreachable = folder !== '' && folder === status.folder && !status.folderReachable
  return (
    <Step title={text.searchTitle} text={text.searchText}>
      <form
        ref={form}
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          submit(text.searchMissing, onFound)
        }}
      >
        <FolderField
          folder={folder}
          hint={text.searchHint}
          error={errors.folder ?? (unreachable ? es.backups.folderUnreachable : undefined)}
          onChange={setFolder}
        />
        {errors.form && <FieldError>{errors.form}</FieldError>}
        <StepActions onBack={onBack}>
          <Button type="submit" disabled={saving} aria-busy={saving}>
            {text.search}
          </Button>
        </StepActions>
      </form>
    </Step>
  )
}
