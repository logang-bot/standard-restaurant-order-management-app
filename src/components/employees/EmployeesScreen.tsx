import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, LoadFailed, ScreenHeading, Tag, useHighlight } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { useAccess, type Employee } from '@/lib/access'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { EmployeeForm } from './EmployeeForm'

/** Every employee, inactive ones included at the end. */
export function EmployeesScreen() {
  const { data, failed, retry } = useAccess()
  const [form, setForm] = useState<{ employee?: Employee }>()
  const [highlighted, highlight] = useHighlight('employee')
  const text = es.employees
  const employees = data?.employees

  return (
    <div className="max-w-3xl space-y-6">
      <ScreenHeading title={text.title} count={employees && text.count(employees.length)}>
        {employees && employees.length > 0 && (
          <Button onClick={() => setForm({})}>
            <PlusIcon aria-hidden="true" />
            {text.new}
          </Button>
        )}
      </ScreenHeading>
      {failed && <LoadFailed text={es.access.loadFailed} onRetry={retry} />}
      {employees?.length === 0 && <EmptyState title={text.empty} hint={text.emptyHint} />}
      {employees && employees.length > 0 && (
        <table className={TABLE} aria-label={text.title}>
          <thead>
            <tr>
              <th className={cn(HEAD, 'w-full')}>{es.menu.name}</th>
              <th className={HEAD}>{text.role}</th>
              <th className={HEAD}>{text.pin}</th>
              <th className={HEAD}>
                <span className="sr-only">{es.items.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {employees.map((employee) => (
              <tr
                key={employee.id}
                id={`employee-${employee.id}`}
                className={cn(
                  ROW,
                  !employee.active && 'text-muted-foreground',
                  highlighted === employee.id && 'animate-locate',
                )}
              >
                <td className={cn(CELL, 'font-semibold wrap-anywhere')}>
                  {employee.name}
                  {!employee.active && <Tag>{text.inactive}</Tag>}
                </td>
                <td className={cn(CELL, 'whitespace-nowrap')}>{es.access.roles[employee.role]}</td>
                <td className={cn(CELL, 'whitespace-nowrap')}>
                  {employee.hasPin ? text.withPin : text.withoutPin}
                </td>
                <td className={CELL}>
                  <Button
                    variant="ghost"
                    className="text-foreground"
                    aria-label={es.menu.editEntry(employee.name)}
                    onClick={() => setForm({ employee })}
                  >
                    <PencilIcon aria-hidden="true" />
                    {es.common.edit}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {form && (
        <EmployeeForm
          employee={form.employee}
          onClose={() => setForm(undefined)}
          onSaved={(id) => {
            setForm(undefined)
            highlight(id)
          }}
        />
      )}
    </div>
  )
}
