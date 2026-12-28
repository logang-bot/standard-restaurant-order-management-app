import { ArrowLeftIcon } from 'lucide-react'
import { useState } from 'react'
import { BackupsScreen } from '@/components/backups/BackupsScreen'
import { CategoriesScreen } from '@/components/menu/CategoriesScreen'
import { ItemsScreen } from '@/components/menu/ItemsScreen'
import { EmployeesScreen } from '@/components/employees/EmployeesScreen'
import { SettingsScreen } from '@/components/settings/SettingsScreen'
import { TablesScreen } from '@/components/tables/TablesScreen'
import { TicketsScreen } from '@/components/tickets/TicketsScreen'
import { Button } from '@/components/ui/button'
import type { RestoreRequest } from '@/lib/backups'
import { es } from '@/strings/es'

export type ManageSection = 'items' | 'categories' | 'tables' | 'employees' | 'tickets' | 'backups' | 'settings'

const SECTIONS: { id: ManageSection; title: string }[] = [
  { id: 'items', title: es.items.title },
  { id: 'categories', title: es.categories.title },
  { id: 'tables', title: es.tables.title },
  { id: 'employees', title: es.employees.title },
  { id: 'tickets', title: es.tickets.title },
  { id: 'backups', title: es.backups.title },
  { id: 'settings', title: es.settings.title },
]

/** The manager's area, in place of the order view. Later changes add sections. */
export function ManageArea({
  section,
  restore,
  onSection,
  onClose,
}: {
  section: ManageSection
  restore?: RestoreRequest
  onSection: (section: ManageSection) => void
  onClose: () => void
}) {
  // Sections stay in the page once opened, only hidden, so nothing typed in
  // them is lost.
  const [visited, setVisited] = useState([section])
  if (!visited.includes(section)) setVisited([...visited, section])

  const screens: Record<ManageSection, React.ReactNode> = {
    items: <ItemsScreen onOpenCategories={() => onSection('categories')} />,
    categories: <CategoriesScreen />,
    tables: <TablesScreen />,
    employees: <EmployeesScreen />,
    tickets: <TicketsScreen />,
    backups: <BackupsScreen restore={restore} />,
    settings: <SettingsScreen />,
  }

  return (
    <div className="flex min-h-0 flex-1">
      <nav aria-label={es.manage.title} className="flex w-60 shrink-0 flex-col gap-2 overflow-y-auto border-r bg-card p-4">
        <Button variant="ghost" className="mb-2 justify-start" onClick={onClose}>
          <ArrowLeftIcon aria-hidden="true" />
          {es.manage.backToOrders}
        </Button>
        {SECTIONS.map(({ id, title }) => (
          <Button
            key={id}
            variant="ghost"
            aria-current={id === section ? 'page' : undefined}
            className="justify-start aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
            onClick={() => onSection(id)}
          >
            {title}
          </Button>
        ))}
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        {SECTIONS.filter(({ id }) => visited.includes(id)).map(({ id }) => (
          // Each scrolls by itself, so the header and the navigation stay in view.
          // The space at the end lets the last row scroll clear of the toast.
          <div key={id} hidden={id !== section} className="relative min-h-0 flex-1 overflow-y-auto p-8 pb-28">
            {screens[id]}
          </div>
        ))}
      </main>
    </div>
  )
}
