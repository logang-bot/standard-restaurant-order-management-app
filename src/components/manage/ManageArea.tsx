import { ArrowLeftIcon } from 'lucide-react'
import { useState } from 'react'
import { BackupsScreen } from '@/components/backups/BackupsScreen'
import { CategoriesScreen } from '@/components/menu/CategoriesScreen'
import { ItemsScreen } from '@/components/menu/ItemsScreen'
import { EmployeeForm } from '@/components/employees/EmployeeForm'
import { EmployeesScreen } from '@/components/employees/EmployeesScreen'
import { SettingsScreen } from '@/components/settings/SettingsScreen'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/lib/access'
import type { RestoreRequest } from '@/lib/backups'
import { es } from '@/strings/es'

export type ManageSection = 'items' | 'categories' | 'employees' | 'backups' | 'settings'

const SECTIONS: { id: ManageSection; title: string }[] = [
  { id: 'items', title: es.items.title },
  { id: 'categories', title: es.categories.title },
  { id: 'employees', title: es.employees.title },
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
    employees: <EmployeesScreen />,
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
        <Unprotected />
        {SECTIONS.filter(({ id }) => visited.includes(id)).map(({ id }) => (
          // Each scrolls by itself, so the header and the navigation stay in view.
          // The space at the end lets the last row scroll clear of the toast.
          <div key={id} hidden={id !== section} className="min-h-0 flex-1 overflow-y-auto p-8 pb-28">
            {screens[id]}
          </div>
        ))}
      </main>
    </div>
  )
}

/** Until there is a manager, anyone can open Administrar. */
function Unprotected() {
  const { data } = useAccess()
  const [creating, setCreating] = useState(false)
  if (!data || data.hasManager) return null
  return (
    <section
      aria-label={es.manage.unprotected}
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-warning bg-warning-soft px-8 py-3 text-warning-text"
    >
      <div>
        <p className="font-semibold">{es.manage.unprotected}</p>
        <p>{es.manage.unprotectedHint}</p>
      </div>
      <Button onClick={() => setCreating(true)}>{es.manage.createManager}</Button>
      {creating && (
        <EmployeeForm onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />
      )}
    </section>
  )
}
