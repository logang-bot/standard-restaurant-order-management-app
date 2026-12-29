import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ScreenHeading, Tag, useHighlight } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { errorText } from '@/lib/api'
import { useMenu, type Category } from '@/lib/menu'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { CategoryForm } from './CategoryForm'
import { CategoryDot, MenuLoadFailed } from './parts'
import { SortableRow, SortableRows } from './SortableRows'

/** Every category, hidden ones included, in the order of the menu. */
export function CategoriesScreen() {
  const { menu, failed, change } = useMenu()
  const { showError } = useToast()
  const [form, setForm] = useState<{ category?: Category }>()
  const [highlighted, highlight] = useHighlight('category')
  const text = es.categories
  const newButton = (
    <Button onClick={() => setForm({})}>
      <PlusIcon aria-hidden="true" />
      {text.new}
    </Button>
  )

  async function move(id: number, beforeId: number | null) {
    try {
      await change('POST', `/api/menu/categories/${id}/move`, { beforeId })
    } catch (err) {
      showError(errorText(err))
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <ScreenHeading title={text.title} count={menu && text.count(menu.categories.length)}>
        {menu && menu.categories.length > 0 && newButton}
      </ScreenHeading>
      {failed && <MenuLoadFailed />}
      {menu?.categories.length === 0 && (
        <EmptyState title={text.empty} hint={text.emptyHint}>
          {newButton}
        </EmptyState>
      )}
      {menu && menu.categories.length > 0 && (
        <SortableRows entries={menu.categories} onMove={move}>
          {(categories) => (
            <table className={TABLE} aria-label={text.title}>
              <thead>
                <tr>
                  <th className={HEAD}>
                    <span className="sr-only">{es.menu.order}</span>
                  </th>
                  <th className={cn(HEAD, 'w-full')}>{es.menu.name}</th>
                  <th className={HEAD}>{text.items}</th>
                  <th className={HEAD}>
                    <span className="sr-only">{es.items.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <SortableRow
                    key={category.id}
                    id={`category-${category.id}`}
                    entry={category}
                    className={cn(ROW, highlighted === category.id && 'animate-locate')}
                  >
                    <td className={cn(CELL, !category.active && 'text-muted-foreground')}>
                      <span className="flex items-center gap-3">
                        <CategoryDot color={category.color} />
                        <span className="min-w-0 font-medium wrap-anywhere">
                          {category.name}
                          {!category.active && <Tag>{text.hidden}</Tag>}
                        </span>
                      </span>
                    </td>
                    <td className={cn(CELL, 'whitespace-nowrap tabular-nums')}>
                      {es.items.count(
                        menu.items.filter((item) => item.categoryId === category.id).length,
                      )}
                    </td>
                    <td className={CELL}>
                      <Button
                        variant="ghost"
                        aria-label={es.menu.editEntry(category.name)}
                        onClick={() => setForm({ category })}
                      >
                        <PencilIcon aria-hidden="true" />
                        {es.common.edit}
                      </Button>
                    </td>
                  </SortableRow>
                ))}
              </tbody>
            </table>
          )}
        </SortableRows>
      )}
      {form && (
        <CategoryForm
          category={form.category}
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
