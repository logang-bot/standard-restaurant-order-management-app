import { useState } from 'react'
import { BackupsScreen } from '@/components/backups/BackupsScreen'
import { CategoriesScreen } from '@/components/menu/CategoriesScreen'
import { ItemsScreen } from '@/components/menu/ItemsScreen'
import { EmployeesScreen } from '@/components/employees/EmployeesScreen'
import { SalesScreen } from '@/components/sales/SalesScreen'
import { SettingsScreen } from '@/components/settings/SettingsScreen'
import { TablesScreen } from '@/components/tables/TablesScreen'
import { TicketsScreen } from '@/components/tickets/TicketsScreen'
import type { RestoreRequest } from '@/lib/backups'
import { ManageNav, SECTIONS, type ManageSection } from './ManageNav'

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
    sales: <SalesScreen inView={section === 'sales'} />,
    tickets: <TicketsScreen />,
    backups: <BackupsScreen restore={restore} />,
    settings: <SettingsScreen />,
  }

  return (
    <div className="flex min-h-0 flex-1">
      <ManageNav section={section} onSection={onSection} onClose={onClose} />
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
