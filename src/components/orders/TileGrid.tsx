import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { CategoryColor, MenuItem } from '@/lib/menu'
import { fitTiles } from '@/lib/tiles'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { DishTile } from './DishTile'

export interface Dish {
  item: MenuItem
  color: CategoryColor
  /** Its category's name, where it isn't obvious. */
  category?: string
  /** How many are in the bar. */
  quantity: number
}

/** The space around the tiles, for the focus outline. */
const PADDING_REM = 0.5

/** By the height of the tile, in rem. */
const NAME_SIZES = [
  { from: 10, rem: 1.5, name: 'text-2xl', price: 'text-lg' },
  { from: 0, rem: 1.25, name: 'text-xl', price: 'text-base' },
]
/** Of a name. Two lines of one, the category and the price fit in the smallest tile. */
const NAME_LINE_HEIGHT = 1.1
/** What a tile has besides the name: its edges, the category and the price. */
const REST_REM = 4

/** The size of an element, and the text size of the page, as they change. When the
 *  order comes or goes it is measured in the same update, so that the tiles are
 *  already fitted when they start to glide. */
function useSpace(orderInView: boolean) {
  const element = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState({ width: 0, height: 0, rootFontSize: 16 })
  useLayoutEffect(() => {
    const box = element.current!
    function measure() {
      const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const padding = 2 * PADDING_REM * rootFontSize
      setSpace({ width: box.clientWidth - padding, height: box.clientHeight - padding, rootFontSize })
    }
    measure()
    // Before the browser paints. Later, the tiles would be seen for a moment with
    // the columns of the space that they had.
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(box)
    return () => observer.disconnect()
  }, [orderInView])
  return [element, space] as const
}

/** The dishes, as large as the space allows. */
export function TileGrid({
  dishes,
  orderInView,
  onAdd,
  onMark,
}: {
  dishes: Dish[]
  orderInView: boolean
  onAdd: (item: MenuItem) => void
  /** Sold out, or available again. */
  onMark: (item: MenuItem) => void
}) {
  // The box outside doesn't scroll, so its size doesn't depend on what fits.
  const [box, { width, height, rootFontSize }] = useSpace(orderInView)
  const fit = fitTiles(dishes.length, width, height, rootFontSize)
  const rem = fit.height / rootFontSize
  // Names snap to the type scale, and the price is one step smaller.
  const size = NAME_SIZES.find((size) => rem >= size.from)!
  const nameLines = Math.max(2, Math.floor((rem - REST_REM) / (size.rem * NAME_LINE_HEIGHT)))

  return (
    <div ref={box} className="relative min-h-31 flex-1 short:min-h-20">
      <ul
        aria-label={es.orders.dishes}
        // Not clipped while they all fit: a tile can glide from where the order is.
        className={cn('absolute inset-0 grid content-start p-2', fit.scroll && 'overflow-y-auto')}
        style={{
          gap: fit.gap,
          gridTemplateColumns: `repeat(${fit.columns}, minmax(0, 1fr))`,
          gridAutoRows: fit.height,
        }}
      >
        {dishes.map((dish, index) => (
          <DishTile
            key={dish.item.id}
            dish={dish}
            index={index}
            nameClass={size.name}
            nameLines={nameLines}
            priceClass={size.price}
            onAdd={() => onAdd(dish.item)}
            onMark={() => onMark(dish.item)}
          />
        ))}
      </ul>
    </div>
  )
}
