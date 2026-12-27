import { CircleSlash2Icon } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { formatMoney } from '@/lib/money'
import { reducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import type { Dish } from './TileGrid'

const HOLD_MS = 500
/** A finger is never quite still. */
const HOLD_MOVE_PX = 10
const REFUSE: Keyframe[] = [
  { transform: 'none' },
  { transform: 'translateX(-4px)' },
  { transform: 'translateX(4px)' },
  { transform: 'none' },
]

/** For giving the focus back to a tile. */
export const tileId = (itemId: number) => `dish-${itemId}`

/** Calls `onHold` when a finger stays on an element, and then keeps the click
 *  that follows from counting. A mouse has its right button for that. */
function useHold(onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const start = useRef({ x: 0, y: 0 })
  const held = useRef(false)
  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])

  return {
    onPointerDown(event: PointerEvent) {
      held.current = false
      stop()
      if (event.pointerType === 'mouse') return
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = setTimeout(() => {
        held.current = true
        onHold()
      }, HOLD_MS)
    },
    onPointerMove(event: PointerEvent) {
      const { x, y } = start.current
      if (Math.hypot(event.clientX - x, event.clientY - y) > HOLD_MOVE_PX) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    /** Whether this click is the end of the gesture. One from the keyboard,
     *  without a detail, never is. */
    wasHeld(detail: number) {
      const was = held.current && detail > 0
      held.current = false
      return was
    },
  }
}

/** One dish: tapping it adds one to the bar. */
export function DishTile({
  dish: { item, color, category, quantity },
  index,
  nameClass,
  nameLines,
  priceClass,
  onAdd,
  onMark,
}: {
  dish: Dish
  index: number
  nameClass: string
  /** How many lines of the name fit. */
  nameLines: number
  priceClass: string
  onAdd: () => void
  onMark: () => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const { wasHeld, ...hold } = useHold(onMark)

  function keyDown(event: KeyboardEvent) {
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
    // Without the right-click that the webview would send for these keys.
    event.preventDefault()
    onMark()
  }

  return (
    <li
      className="@container grid animate-tile-in"
      style={{ animationDelay: `${Math.min(index, 16) * 8}ms` }}
    >
      <button
        ref={button}
        id={tileId(item.id)}
        type="button"
        // Not `disabled`: it has to be in reach to make it available again.
        aria-disabled={item.soldOut || undefined}
        title={item.soldOut ? es.orders.mark.availableHelp : es.orders.mark.soldOutHelp}
        className={cn(
          'relative flex min-w-0 touch-manipulation flex-col justify-between overflow-hidden rounded-md border px-3.5 py-2.5 text-left [-webkit-touch-callout:none]',
          'transition-[box-shadow,scale] duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
          item.soldOut
            ? 'cursor-not-allowed bg-muted text-muted-foreground'
            : 'tile text-card-foreground hover:shadow-md active:scale-97',
          quantity > 0 && 'border-primary shadow-md ring-1 ring-primary',
        )}
        style={{ '--tile-color': `var(--category-${color})` } as CSSProperties}
        onClick={(event) => {
          if (wasHeld(event.detail)) return
          if (!item.soldOut) return onAdd()
          if (!reducedMotion()) button.current?.animate?.(REFUSE, { duration: 280 })
        }}
        onContextMenu={(event) => {
          event.preventDefault()
          onMark()
        }}
        onKeyDown={keyDown}
        {...hold}
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 left-0 w-1',
            item.soldOut ? 'bg-switch-off opacity-50' : 'bg-(--tile-color)',
          )}
        />
        <span className={cn('block', quantity > 0 && 'pr-8')}>
          {category && (
            <span className="mb-0.5 block truncate text-xs font-bold tracking-wider text-muted-foreground uppercase">
              {category}
            </span>
          )}
          <span
            data-name
            // The size goes first, or its line height would replace this one.
            className={cn(
              nameClass,
              'line-clamp-2 leading-tight font-bold wrap-anywhere',
              item.soldOut && 'line-through decoration-2',
            )}
            style={{ WebkitLineClamp: nameLines }}
          >
            {item.name}
          </span>
        </span>
        <span
          className={cn(
            priceClass,
            'flex items-end justify-between gap-1 leading-tight font-semibold text-muted-foreground tabular-nums',
          )}
        >
          {formatMoney(item.priceCentavos)}
          {item.soldOut && (
            // Next to the price there is room for the border from 11rem, and for the icon from 13.
            <span className="inline-flex items-center gap-1 text-xs leading-none font-bold text-card-foreground @[11rem]:rounded-full @[11rem]:border @[11rem]:bg-card @[11rem]:px-2 @[11rem]:py-0.5 @[11rem]:text-sm @[11rem]:leading-none">
              <CircleSlash2Icon aria-hidden="true" className="hidden size-3.5 @[13rem]:block" />
              {es.orders.soldOut}
            </span>
          )}
        </span>
        {quantity > 0 && (
          <span
            // Again each time it changes, so the pop is seen.
            key={quantity}
            className="absolute top-2.5 right-2.5 grid h-7.5 min-w-7.5 animate-pop place-items-center rounded-full bg-primary px-2 font-bold text-primary-foreground tabular-nums"
          >
            <span aria-hidden="true">{quantity}</span>
            <span className="sr-only">{es.orders.inOrder(quantity)}</span>
          </span>
        )}
      </button>
    </li>
  )
}
