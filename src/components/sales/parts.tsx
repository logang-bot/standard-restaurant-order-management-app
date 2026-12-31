import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The tables of *Ventas*. They are inside a card, which has the border. */
export const INNER_TABLE =
  'w-full border-separate border-spacing-0 [&_:is(td,th):first-child]:pl-0 [&_:is(td,th):last-child]:pr-0 [&_tbody_td]:border-t'
export const NUMBER = 'text-right whitespace-nowrap tabular-nums'

/** One part of the sales, with its title and what changes how it is seen. */
export function SalesCard({
  title,
  aside,
  className,
  children,
}: {
  title: string
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section aria-label={title} className={cn('space-y-3 rounded-lg border bg-card p-6 shadow-sm', className)}>
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h3 className="text-section">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}
