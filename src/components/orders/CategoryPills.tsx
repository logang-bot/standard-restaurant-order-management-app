import { SearchIcon, StarIcon } from 'lucide-react'
import type { RefObject } from 'react'
import { CategoryDot } from '@/components/menu/parts'
import { PILL, PILL_ON } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import type { CategoryColor, MenuItem } from '@/lib/menu'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** *Populares*, or a category by its ID. */
export type PillId = 'popular' | number

export interface PillData {
  id: PillId
  name: string
  /** *Populares* has none. */
  color?: CategoryColor
  dishes: MenuItem[]
}

/** What part of the menu is shown, and the search. */
export function CategoryPills({
  pills,
  selected,
  query,
  field,
  onSelect,
  onQuery,
}: {
  pills: PillData[]
  /** `undefined` during a search, which looks in all of them. */
  selected: PillId | undefined
  query: string
  field: RefObject<HTMLInputElement | null>
  onSelect: (id: PillId) => void
  onQuery: (query: string) => void
}) {
  return (
    // The search takes what the pills leave, and stays next to them when they
    // need more rows. In a short window they get two and then scroll. The
    // padding keeps the focus outline from being cut.
    <div className="flex shrink-0 items-start gap-2">
      <div
        role="group"
        aria-label={es.orders.categories}
        className="-m-1.5 flex min-w-0 flex-wrap gap-2 p-1.5 short:max-h-25 short:overflow-y-auto"
      >
        {pills.map((pill) => (
          <button
            key={pill.id}
            type="button"
            aria-pressed={pill.id === selected}
            className={cn(
              PILL,
              'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
              pill.id === selected && PILL_ON,
            )}
            onClick={() => onSelect(pill.id)}
          >
            {pill.color ? (
              <CategoryDot color={pill.color} />
            ) : (
              <StarIcon aria-hidden="true" className="size-4 fill-current text-star" />
            )}
            <span data-name className="min-w-0 wrap-anywhere">
              {pill.name}
            </span>
            <span
              aria-hidden="true"
              className="hidden text-xs font-bold text-muted-foreground tabular-nums min-[1500px]:inline"
            >
              {pill.dishes.length}
            </span>
          </button>
        ))}
      </div>
      <div className="relative ml-auto max-w-64 min-w-32 flex-[1_1_8rem]">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 my-auto size-5 text-muted-foreground"
        />
        <Input
          ref={field}
          aria-label={es.orders.find}
          placeholder={es.orders.findPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className={cn('pl-10 text-ellipsis', query.trim() && 'border-primary')}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </div>
    </div>
  )
}
