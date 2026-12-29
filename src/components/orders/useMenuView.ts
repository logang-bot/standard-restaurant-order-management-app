import { useRef, useState } from 'react'
import type { DraftLine } from '@/lib/draft'
import type { Menu, MenuItem } from '@/lib/menu'
import { dishesWith, pillsOf, type PillData, type PillId } from '@/lib/menuPills'
import { searchKey } from '@/lib/text'
import type { Dish } from './TileGrid'

export type MenuView = ReturnType<typeof useMenuView>

/** What part of the menu is in view: a category, or what was searched. */
export function useMenuView(menu: Menu | undefined, lines: DraftLine[]) {
  const search = useMenuSearch()
  const [selected, setSelected] = useState<PillId>('popular')
  const pills = menu ? pillsOf(menu) : []
  const pill = pills.find((pill) => pill.id === selected) ?? pills[0]
  // The selected category went away, and doesn't come back by itself.
  if (pill && pill.id !== selected && selected !== 'popular') setSelected(pill.id)

  const text = searchKey(search.query)
  const found = text ? dishesWith(pills, text) : (pill?.dishes ?? [])
  const naming = !!text || pill?.id === 'popular'
  return {
    ...search,
    pills,
    pill,
    searching: !!text,
    dishes: found.map((item) => dishOf(item, { pills, lines, naming })),
    choose(id: PillId) {
      search.search('')
      setSelected(id)
    },
    /** Goes back to the start later, unless someone changed it since this. */
    backToStart: () => () => {
      search.clearIf(search.query)
      setSelected((current) => (current === selected ? 'popular' : current))
    },
  }
}

/** What is searched in the menu. */
function useMenuSearch() {
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement>(null)
  /** A dish was added from the search, or the order was sent, so the next
   *  character is another one. */
  const used = useRef(false)
  return {
    query,
    field,
    search(next: string) {
      used.current = false
      setQuery(next)
    },
    clearIf: (asBefore: string) => setQuery((current) => (current === asBefore ? '' : current)),
    markUsed: () => void (used.current = true),
    startsAgain: () => used.current && query !== '',
  }
}

/** A dish as its tile shows it. */
function dishOf(
  item: MenuItem,
  { pills, lines, naming }: { pills: PillData[]; lines: DraftLine[]; naming: boolean },
): Dish {
  const category = pills.find((pill) => pill.id === item.categoryId)!
  return {
    item,
    color: category.color!,
    category: naming ? category.name : undefined,
    quantity: lines.find((line) => line.itemId === item.id)?.quantity ?? 0,
  }
}
