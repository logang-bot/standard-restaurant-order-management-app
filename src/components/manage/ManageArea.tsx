import { ArrowLeftIcon } from 'lucide-react'
import { BackupsScreen } from '@/components/backups/BackupsScreen'
import { Button } from '@/components/ui/button'
import type { RestoreRequest } from '@/lib/backups'
import { es } from '@/strings/es'

/** The manager's area, in place of the order view. Later changes add sections. */
export function ManageArea({
  restore,
  onClose,
}: {
  restore?: RestoreRequest
  onClose: () => void
}) {
  return (
    <div className="flex flex-1">
      <nav aria-label={es.manage.title} className="flex w-60 shrink-0 flex-col gap-2 border-r bg-card p-4">
        <Button variant="ghost" className="justify-start" onClick={onClose}>
          <ArrowLeftIcon aria-hidden="true" />
          {es.manage.backToOrders}
        </Button>
        <Button
          variant="ghost"
          className="justify-start bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground"
          aria-current="page"
        >
          {es.backups.title}
        </Button>
      </nav>
      <main className="min-w-0 flex-1 p-8">
        <BackupsScreen restore={restore} />
      </main>
    </div>
  )
}
