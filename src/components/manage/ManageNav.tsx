import {
  ArmchairIcon, ArrowLeftIcon, ChartColumnIcon, DatabaseBackupIcon, LayoutGridIcon, ReceiptTextIcon, SettingsIcon, UsersIcon, UtensilsIcon,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'

export type ManageSection = 'items' | 'categories' | 'tables' | 'employees' | 'sales' | 'tickets' | 'backups' | 'settings'

export const SECTIONS: { id: ManageSection; title: string; icon: LucideIcon }[] = [
  { id: 'items', title: es.items.title, icon: UtensilsIcon },
  { id: 'categories', title: es.categories.title, icon: LayoutGridIcon },
  { id: 'tables', title: es.tables.title, icon: ArmchairIcon },
  { id: 'employees', title: es.employees.title, icon: UsersIcon },
  { id: 'sales', title: es.sales.title, icon: ChartColumnIcon },
  { id: 'tickets', title: es.tickets.title, icon: ReceiptTextIcon },
  { id: 'backups', title: es.backups.title, icon: DatabaseBackupIcon },
  { id: 'settings', title: es.settings.title, icon: SettingsIcon },
]

/** The sections of Administrar, and the way out. */
export function ManageNav({
  section,
  onSection,
  onClose,
}: {
  section: ManageSection
  onSection: (section: ManageSection) => void
  onClose: () => void
}) {
  return (
    <nav aria-label={es.manage.title} className="w-60 shrink-0 overflow-y-auto border-r bg-card p-4">
      <Button variant="ghost" className="mb-4 w-full justify-start" onClick={onClose}>
        <ArrowLeftIcon aria-hidden="true" />
        {es.manage.backToOrders}
      </Button>
      <div className="relative flex flex-col gap-2">
        <Mark at={SECTIONS.findIndex(({ id }) => id === section)} />
        {SECTIONS.map(({ id, title, icon: Icon }) => (
          <Button
            key={id}
            variant="ghost"
            aria-current={id === section ? 'page' : undefined}
            className="relative justify-start aria-[current=page]:hover:bg-transparent"
            onClick={() => onSection(id)}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} />
            {title}
          </Button>
        ))}
      </div>
    </nav>
  )
}

/** What the chosen section is on. It slides from one to the other: each takes 3rem
 *  with the space below it. */
function Mark({ at }: { at: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ '--at': at } as CSSProperties}
      className="absolute inset-x-0 top-0 h-10 translate-y-[calc(var(--at)*3rem)] rounded-full border border-gold-edge bg-choice transition-[translate] duration-450 ease-[cubic-bezier(0.65,0,0.25,1)]"
    />
  )
}
