import { PencilIcon, StarIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { Tag } from '@/components/manage/parts'
import { CELL, HEAD, TABLE } from '@/components/manage/table'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { Category, MenuItem } from '@/lib/menu'
import { formatMoney } from '@/lib/money'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { CategoryDot } from './parts'

const text = es.items

/** The items, each in a row with `ItemCells`. */
export function ItemTable({ sortable = false, children }: { sortable?: boolean; children: ReactNode }) {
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

/** One item: what it is, and what is changed in the list itself. */
export function ItemCells({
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
        <p className="font-medium wrap-anywhere">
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
      <td className={cn(CELL, 'text-right font-medium whitespace-nowrap tabular-nums', muted)}>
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
            strokeWidth={1.5}
            className={item.popular ? 'fill-current text-star' : 'text-muted-foreground'}
          />
        </Button>
      </td>
      <td className={CELL}>
        <label className="flex min-h-10 items-center gap-3 font-medium">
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
