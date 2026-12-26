import { open } from '@tauri-apps/plugin-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { es } from '@/strings/es'

/** The native folder picker only exists in the desktop app. */
const isDesktopApp = () => '__TAURI_INTERNALS__' in window

/** The backup folder: chosen in the desktop app, typed in a browser. */
export function FolderField({
  folder,
  hint = es.backups.folderHint,
  error,
  onChange,
}: {
  folder: string
  hint?: string
  error?: string
  onChange: (folder: string) => void
}) {
  const text = es.backups

  async function pick() {
    const picked = await open({
      directory: true,
      title: text.pickFolder,
      defaultPath: folder || undefined,
    })
    if (picked) onChange(picked)
  }

  return (
    <div className="space-y-2">
      {isDesktopApp() ? (
        <>
          <p className="font-semibold">{text.folder}</p>
          <p className="break-all">{folder || text.noFolder}</p>
          <Button type="button" variant="outline" onClick={() => void pick()}>
            {text.pickFolder}
          </Button>
        </>
      ) : (
        <>
          <Label htmlFor="backup-folder">{text.folder}</Label>
          <Input
            id="backup-folder"
            aria-invalid={!!error}
            aria-describedby={error ? 'backup-folder-error' : undefined}
            value={folder}
            onChange={(event) => onChange(event.target.value)}
          />
        </>
      )}
      {error && (
        <p id="backup-folder-error" role="alert" className="measure text-destructive-text">
          {error}
        </p>
      )}
      <p className="measure text-muted-foreground">{hint}</p>
    </div>
  )
}
