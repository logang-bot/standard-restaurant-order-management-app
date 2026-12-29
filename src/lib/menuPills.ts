import { es } from '@/strings/es'
import type { Category, CategoryColor, Menu, MenuItem } from './menu'
import { searchKey } from './text'

/** *Populares*, or a category by its ID. */
export type PillId = 'popular' | number

export interface PillData {
  id: PillId
  name: string
  /** *Populares* has none. */
  color?: CategoryColor
  dishes: MenuItem[]
}

/** *Populares*, and each visible category with something to order. */
export function pillsOf({ categories, items }: Menu): PillData[] {
  const visible = categories
    .filter((category) => category.active)
    .map((category) => pillOf(category, items))
    .filter((pill) => pill.dishes.length > 0)
  const popular = visible.flatMap((pill) => pill.dishes).filter((item) => item.popular)
  if (popular.length === 0) return visible
  return [{ id: 'popular', name: es.orders.popular, dishes: popular }, ...visible]
}

const pillOf = ({ id, name, color }: Category, items: MenuItem[]): PillData => ({
  id,
  name,
  color,
  dishes: items.filter((item) => item.active && item.categoryId === id),
})

/** The dishes of the whole menu that have this in their name. */
export const dishesWith = (pills: PillData[], text: string) =>
  pills
    .filter((pill) => pill.id !== 'popular')
    .flatMap((pill) => pill.dishes)
    .filter((item) => searchKey(item.name).includes(text))
