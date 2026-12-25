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
      className="border-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100 hover:text-amber-950"
    >
      <TriangleAlertIcon aria-hidden="true" />
      {es.backups.warning[status.warning]}
    </Button>
  )
}
