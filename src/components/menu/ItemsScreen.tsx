import { PencilIcon, PlusIcon, StarIcon } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { EmptyState, ScreenHeading, Tag, useHighlight } from '@/components/manage/parts'
import { CELL, HEAD, ROW, TABLE } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { PILL, PILL_ON } from '@/components/ui/form'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/components/ui/toast'
import { errorText } from '@/lib/api'
import { useMenu, type Category, type Menu, type MenuItem } from '@/lib/menu'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { ItemForm } from './ItemForm'
import { CategoryDot, MenuLoadFailed } from './parts'
import { SortableRow, SortableRows } from './SortableRows'

const text = es.items

/** Every item of the menu, by category. */
export function ItemsScreen({ onOpenCategories }: { onOpenCategories: () => void }) {
  const { menu, failed } = useMenu()
  if (!menu) {
    return (
      <div className="space-y-6">
        <ScreenHeading title={text.title} />
        {failed && <MenuLoadFailed />}
      </div>
    )
  }
  return <Loaded menu={menu} onOpenCategories={onOpenCategories} />
}

function Loaded({ menu, onOpenCategories }: { menu: Menu; onOpenCategories: () => void }) {
  const { change } = useMenu()
  const { showError } = useToast()
  const [chosen, setChosen] = useState<number>()
  const [showHidden, setShowHidden] = useState(true)
  const [form, setForm] = useState<{ item?: MenuItem }>()
  const [highlighted, highlight] = useHighlight('item')

  const listed = showHidden ? menu.items : menu.items.filter((item) => item.active)
  // Nothing in a hidden category is visible, so it goes with the hidden items.
  const filters = showHidden ? menu.categories : menu.categories.filter((c) => c.active)
  /** `undefined` is *Todos*. */
  const filter = filters.find((category) => category.id === chosen)
  const items = filter ? listed.filter((item) => item.categoryId === filter.id) : listed
  const firstVisible = menu.categories.find((category) => category.active)
  const newButton = (label: string) => (
    <Button disabled={!firstVisible} onClick={() => setForm({})}>
      <PlusIcon aria-hidden="true" />
      {label}
    </Button>
  )

  /** Saves one change made in the list itself. */
  async function save(method: 'POST' | 'PATCH', path: string, body: unknown) {
    try {
      await change(method, path, body)
    } catch (err) {
      showError(errorText(err))
    }
  }

  const categoryOf = (item: MenuItem) => menu.categories.find((c) => c.id === item.categoryId)!
  const cells = (item: MenuItem) => (
    <ItemCells
      item={item}
      category={categoryOf(item)}
      onChange={(changes) => save('PATCH', `/api/menu/items/${item.id}`, changes)}
      onEdit={() => setForm({ item })}
    />
  )
  const rowProps = (item: MenuItem) => ({
    id: `item-${item.id}`,
    className: cn(ROW, highlighted === item.id && 'animate-locate'),
  })

  let body: ReactNode
  if (menu.items.length === 0 && !firstVisible) {
    body = (
      <EmptyState title={text.noCategories} hint={text.noCategoriesHint}>
        <Button onClick={onOpenCategories}>{text.openCategories}</Button>
      </EmptyState>
    )
  } else if (menu.items.length === 0) {
    body = (
      <EmptyState title={text.empty} hint={text.emptyHint}>
        {newButton(text.createFirst)}
      </EmptyState>
    )
  } else {
    body = (
      <>
        {!firstVisible && (
          <div className="flex flex-wrap items-center gap-4">
            <p>{text.noVisibleCategories}</p>
            <Button variant="outline" onClick={onOpenCategories}>
              {text.openCategories}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div role="group" aria-label={text.filter} className="flex min-w-0 flex-1 flex-wrap gap-2">
            <FilterPill
              name={text.all}
              count={listed.length}
              selected={!filter}
              onSelect={() => setChosen(undefined)}
            />
            {filters.map((category) => (
              <FilterPill
                key={category.id}
                name={category.name}
                category={category}
                count={listed.filter((item) => item.categoryId === category.id).length}
                selected={category === filter}
                onSelect={() => setChosen(category.id)}
              />
            ))}
          </div>
          <label className="flex min-h-10 items-center gap-3 font-semibold">
            <Switch checked={showHidden} onCheckedChange={setShowHidden} />
            {text.showHidden}
          </label>
        </div>
        {!filter && <p className="text-muted-foreground">{text.reorderHint}</p>}
        {items.length === 0 ? (
          <EmptyState title={text.nothingToList} />
        ) : filter ? (
          <SortableRows
            key={filter.id}
            entries={items}
            onMove={(id, beforeId) => save('POST', `/api/menu/items/${id}/move`, { beforeId })}
          >
            {(ordered) => (
              <ItemTable sortable>
                {ordered.map((item) => (
                  <SortableRow key={item.id} entry={item} {...rowProps(item)}>
                    {cells(item)}
                  </SortableRow>
                ))}
              </ItemTable>
            )}
          </SortableRows>
        ) : (
          <ItemTable>
            {items.map((item) => (
              <tr key={item.id} {...rowProps(item)}>
                {cells(item)}
              </tr>
            ))}
          </ItemTable>
        )}
      </>
    )
  }

  return (
    <div className="max-w-6xl space-y-6">
      <ScreenHeading title={text.title} count={text.count(listed.length)}>
        {menu.items.length > 0 && newButton(text.new)}
      </ScreenHeading>
      {body}
      {form && (
        <ItemForm
          item={form.item}
          categoryId={filter?.active ? filter.id : (firstVisible?.id ?? 0)}
          categories={menu.categories}
          onClose={() => setForm(undefined)}
          onSaved={(id, categoryId) => {
            setForm(undefined)
            // Follows the item, unless every category is listed.
            if (filter) setChosen(categoryId)
            highlight(id)
          }}
        />
      )}
    </div>
  )
}

function FilterPill({
  name,
  category,
  count,
  selected,
  onSelect,
}: {
  name: string
  category?: Category
  count: number
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        PILL,
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected && PILL_ON,
      )}
    >
      {category && <CategoryDot color={category.color} />}
      <span className="min-w-0 wrap-anywhere">{name}</span>
      {category && !category.active && <Tag>{es.categories.hidden}</Tag>}
      <span className={cn('tabular-nums', !selected && 'text-muted-foreground')}>{count}</span>
    </button>
  )
}

function ItemTable({ sortable = false, children }: { sortable?: boolean; children: ReactNode }) {
  return (
    <table className={TABLE} aria-label={text.title}>
      <thead>
        <tr>
          {sortable && (
            <th className={HEAD}>
              <span className="sr-only">{es.menu.order}</span>
            </th>
          )}
          <th className={cn(HEAD, 'w-full')}>{es.menu.name}</th>
          <th className={HEAD}>{text.category}</th>
          <th className={cn(HEAD, 'text-right')}>{text.price}</th>
          <th className={HEAD}>{text.popular}</th>
          <th className={HEAD}>{text.today}</th>
          <th className={HEAD}>
            <span className="sr-only">{text.actions}</span>
          </th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

function ItemCells({
  item,
  category,
  onChange,
  onEdit,
}: {
  item: MenuItem
  category: Category
  onChange: (changes: { popular: boolean } | { soldOut: boolean }) => Promise<void>
  onEdit: () => void
}) {
  // One request at a time for each item, however fast the clicks are.
  const busy = useRef(false)
  async function change(changes: Parameters<typeof onChange>[0]) {
    if (busy.current) return
    busy.current = true
    await onChange(changes)
    busy.current = false
  }
  const muted = !item.active && 'text-muted-foreground'

  return (
    <>
      {/* Takes the width left, and lets the description be cut. */}
      <td className={cn(CELL, 'w-full max-w-0', muted)}>
        <p className="font-semibold wrap-anywhere">
          {item.name}
          {!item.active && <Tag>{text.hidden}</Tag>}
        </p>
        {item.description && (
          <p className="truncate text-muted-foreground" title={item.description}>
            {item.description}
          </p>
        )}
      </td>
      <td className={cn(CELL, 'min-w-32', muted)}>
        <span className="flex max-w-44 items-center gap-2">
          <CategoryDot color={category.color} />
          {/* Not wrap-anywhere: the column must be as wide as its longest word. */}
          <span className="min-w-0 wrap-break-word">{category.name}</span>
        </span>
      </td>
      <td className={cn(CELL, 'text-right font-semibold whitespace-nowrap tabular-nums', muted)}>
        {formatMoney(item.priceCentavos)}
      </td>
      <td className={CELL}>
        <Button
          variant="ghost"
          size="icon"
          aria-pressed={item.popular}
          aria-label={text.popularOf(item.name)}
          onClick={() => void change({ popular: !item.popular })}
        >
          <StarIcon
            aria-hidden="true"
            className={item.popular ? 'fill-current text-star' : 'text-muted-foreground'}
          />
        </Button>
      </td>
      <td className={CELL}>
        <label className="flex min-h-10 items-center gap-3 font-semibold">
          <Switch
            aria-label={text.availableOf(item.name)}
            checked={!item.soldOut}
            onCheckedChange={(available) => void change({ soldOut: !available })}
          />
          <span className={cn('min-w-22', item.soldOut && 'text-destructive-text')}>
            {item.soldOut ? text.soldOut : text.available}
          </span>
        </label>
      </td>
      <td className={CELL}>
        <Button variant="ghost" aria-label={es.menu.editEntry(item.name)} onClick={onEdit}>
          <PencilIcon aria-hidden="true" />
          {es.common.edit}
        </Button>
      </td>
    </>
  )
}
