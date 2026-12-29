import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, LoadFailed, ScreenHeading, Tag, useHighlight } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { SortableRow, SortableRows } from '@/components/menu/SortableRows'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { errorText } from '@/lib/api'
import { useDiningTables, type DiningTable } from '@/lib/diningTables'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { TableForm } from './TableForm'

const ROW_ID = 'table'

/** Every table, hidden ones included, in the order reservations offer them. */
export function TablesScreen() {
  const { tables, failed, retry, change } = useDiningTables()
  const { showError } = useToast()
  const [form, setForm] = useState<{ table?: DiningTable }>()
  const [highlighted, highlight] = useHighlight(ROW_ID)
  const text = es.tables
  const newButton = (
    <Button onClick={() => setForm({})}>
      <PlusIcon aria-hidden="true" />
      {text.new}
    </Button>
  )

  async function move(id: number, beforeId: number | null) {
    try {
      await change('POST', `/${id}/move`, { beforeId })
    } catch (err) {
      showError(errorText(err))
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ScreenHeading title={text.title} count={tables && text.count(tables.length)}>
        {tables && tables.length > 0 && newButton}
      </ScreenHeading>
      {failed && <LoadFailed text={text.loadFailed} onRetry={retry} />}
      {tables?.length === 0 && (
        <EmptyState title={text.empty} hint={text.emptyHint}>
          {newButton}
        </EmptyState>
      )}
      {tables && tables.length > 0 && (
        <SortableRows entries={tables} onMove={move}>
          {(shown) => (
            <table className={TABLE} aria-label={text.title}>
              <thead>
                <tr>
                  <th className={HEAD}>
                    <span className="sr-only">{es.menu.order}</span>
                  </th>
                  <th className={cn(HEAD, 'w-full')}>{es.menu.name}</th>
                  <th className={HEAD}>{text.seats}</th>
                  <th className={HEAD}>
                    <span className="sr-only">{es.items.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((table) => (
                  <TableRow
                    key={table.id}
                    table={table}
                    highlighted={highlighted === table.id}
                    onEdit={() => setForm({ table })}
                  />
                ))}
              </tbody>
            </table>
          )}
        </SortableRows>
      )}
      {form && (
        <TableForm
          table={form.table}
          change={change}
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

function TableRow({ table, highlighted, onEdit }: { table: DiningTable; highlighted: boolean; onEdit: () => void }) {
  return (
    <SortableRow id={`${ROW_ID}-${table.id}`} entry={table} className={cn(ROW, highlighted && 'animate-locate')}>
      <td className={cn(CELL, 'font-medium wrap-anywhere', !table.active && 'text-muted-foreground')}>
        {table.name}
        {!table.active && <Tag>{es.categories.hidden}</Tag>}
      </td>
      <td className={cn(CELL, 'whitespace-nowrap tabular-nums')}>{es.tables.seatCount(table.seats)}</td>
      <td className={CELL}>
        <Button variant="ghost" aria-label={es.menu.editEntry(table.name)} onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          {es.common.edit}
        </Button>
      </td>
    </SortableRow>
  )
}
