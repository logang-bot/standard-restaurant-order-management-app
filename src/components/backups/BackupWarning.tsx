import { TriangleAlertIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBackupStatus } from '@/lib/backups'
import { es } from '@/strings/es'

/** In the header while backups aren't happening. Opens the Backups screen. */
export function BackupWarning({ onOpen }: { onOpen: () => void }) {
  const { status } = useBackupStatus()
  if (!status || status.warning === 'none') return null
  return (
    <Button
      variant="outline"
      onClick={onOpen}
      className="border-warning bg-warning-soft text-warning-text hover:border-warning-text hover:bg-warning-soft hover:text-warning-text"
    >
      <TriangleAlertIcon aria-hidden="true" />
      {es.backups.warning[status.warning]}
    </Button>
  )
}
