import { useState } from 'react'
import { CELL, HEAD } from '@/components/manage/table'
import { CategoryDot } from '@/components/menu/parts'
import { Button } from '@/components/ui/button'
import { RadioPills } from '@/components/ui/form'
import { formatMoney } from '@/lib/money'
import type { SoldCategory, SoldDish } from '@/lib/sales'
import { formatCount } from '@/lib/salesText'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { INNER_TABLE, NUMBER, SalesCard } from './parts'

const text = es.sales
/** How many are in view at first. */
const FIRST = 10
const WIDE_ONLY = 'max-lg:hidden'

type Order = 'quantity' | 'amount'

/** Both have the other one for what is equal. They come by quantity. */
const COMPARE: Record<Order, (a: SoldDish, b: SoldDish) => number> = {
  quantity: (a, b) => b.quantity - a.quantity || b.totalCentavos - a.totalCentavos,
  amount: (a, b) => b.totalCentavos - a.totalCentavos || b.quantity - a.quantity,
}

/** Every dish that was sold. There are never more than in the menu. */
export function DishTable({ dishes, categories }: { dishes: SoldDish[]; categories: SoldCategory[] }) {
  const [order, setOrder] = useState<Order>('quantity')
  const [showsAll, setShowsAll] = useState(false)
  const sorted = [...dishes].sort(COMPARE[order])
  const categoryOf = (dish: SoldDish) => categories.find((category) => category.id === dish.categoryId)
  return (
    <SalesCard
      title={text.dishes}
      aside={
        <RadioPills
          legend={text.ordering}
          legendIsHidden
          options={[
            { value: 'quantity', label: text.byQuantity },
            { value: 'amount', label: text.byAmount },
          ]}
          value={order}
          onChange={setOrder}
        />
      }
    >
      <table className={INNER_TABLE} aria-label={text.dishes}>
        <thead>
          <tr>
            <th className={HEAD}>
              <span className="sr-only">{text.place}</span>
            </th>
            <th className={cn(HEAD, 'w-1/2 max-lg:w-full')}>{text.dish}</th>
            <th className={cn(HEAD, 'w-1/2', WIDE_ONLY)}>{text.category}</th>
            <th className={cn(HEAD, NUMBER)}>{text.quantity}</th>
            <th className={cn(HEAD, NUMBER)}>{text.amount}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, showsAll ? undefined : FIRST).map((dish, i) => (
            <DishRow key={dish.id} place={i + 1} dish={dish} category={categoryOf(dish)} order={order} />
          ))}
        </tbody>
      </table>
      {!showsAll && sorted.length > FIRST && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setShowsAll(true)}>
            {text.seeAll(sorted.length)}
          </Button>
        </div>
      )}
    </SalesCard>
  )
}

/** In a narrow window the category goes below the name. */
function DishRow({ place, dish, category, order }: { place: number; dish: SoldDish; category?: SoldCategory; order: Order }) {
  const dotAndName = category && (
    <span className="flex items-center gap-2">
      <CategoryDot color={category.color} />
      <span className="min-w-0 wrap-anywhere">{category.name}</span>
    </span>
  )
  return (
    <tr>
      <td className={cn(CELL, NUMBER, 'text-muted-foreground')}>{place}</td>
      <td className={cn(CELL, 'wrap-anywhere')}>
        <p className="font-medium">{dish.name}</p>
        <div className="text-muted-foreground lg:hidden">{dotAndName}</div>
      </td>
      <td className={cn(CELL, WIDE_ONLY)}>{dotAndName}</td>
      <td className={cn(CELL, NUMBER, order === 'quantity' && 'font-medium')}>{formatCount(dish.quantity)}</td>
      <td className={cn(CELL, NUMBER, order === 'amount' && 'font-medium')}>{formatMoney(dish.totalCentavos)}</td>
    </tr>
  )
}
