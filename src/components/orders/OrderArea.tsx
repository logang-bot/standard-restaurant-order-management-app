import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Where the order goes: between the dishes and today's orders, or below the
 *  dishes in a window under 1280px. Without an order it takes no space, but what
 *  is in it stays in the page. */
export function OrderArea({ inView, children }: { inView: boolean; children: ReactNode }) {
  // It slides when it appears, and not when someone comes back to the view.
  const [wasAway, setWasAway] = useState(!inView)
  if (!inView && !wasAway) setWasAway(true)
  return (
    <div
      hidden={!inView}
      inert={!inView}
      // It takes all its space at once, so the tiles are fitted only once. The
      // slide doesn't go over today's orders.
      className="min-h-0 [clip-path:inset(0_0_0_-2rem)] px-6 pb-4 [grid-area:bar] short:px-4 short:pb-2 xl:w-80 xl:py-4 xl:pr-4 xl:pl-0 xl:short:py-2 xl:short:pr-4 xl:short:pl-0"
    >
      <div className={cn('xl:h-full', wasAway && inView && 'animate-order-in')}>{children}</div>
    </div>
  )
}
