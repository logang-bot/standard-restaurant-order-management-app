import { ArrowLeftIcon } from 'lucide-react'
import { BackupsScreen } from '@/components/backups/BackupsScreen'
import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'

/** The manager's area, in place of the order view. Later changes add sections. */
export function ManageArea({
  selectBackup,
  onClose,
}: {
  selectBackup?: string
  onClose: () => void
}) {
  return (
    <div className="flex flex-1">
      <nav aria-label={es.manage.title} className="flex w-60 shrink-0 flex-col gap-2 border-r p-4">
        <Button variant="ghost" className="justify-start" onClick={onClose}>
          <ArrowLeftIcon aria-hidden="true" />
          {es.manage.backToOrders}
        </Button>
        <Button variant="secondary" className="justify-start" aria-current="page">
          {es.backups.title}
        </Button>
      </nav>
      <main className="flex-1 p-8">
        <BackupsScreen selectBackup={selectBackup} />
      </main>
    </div>
  )
}
