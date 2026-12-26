import { useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useForm } from '@/components/ui/form'
import { useBackupStatus, type BackupStatus } from '@/lib/backups'

/** Choosing and saving the backup folder. Never sends the days to keep: until
 *  someone sets them here, a restore can bring its own. */
export function useFolderForm(allowSaving: () => Promise<void>) {
  const { api } = useConnection()
  const { status, setStatus } = useBackupStatus()
  const { form, errors, saving, refuse, clearError, save } = useForm<'folder'>()
  const [folder, setFolder] = useState(status?.folder ?? '')

  /** `missing` is the text for no folder. */
  function submit(missing: string, onSaved: (status: BackupStatus) => void) {
    if (!folder.trim()) return refuse({ folder: missing })
    void save(
      async () => {
        await allowSaving()
        const next = await api.send<BackupStatus>('PUT', '/api/backups/settings', { folder })
        setStatus(next)
        onSaved(next)
      },
      (code) => (code.startsWith('backup_folder_') ? 'folder' : undefined),
    )
  }

  return {
    form,
    errors,
    saving,
    folder,
    setFolder: (next: string) => {
      setFolder(next)
      clearError('folder')
    },
    submit,
  }
}
