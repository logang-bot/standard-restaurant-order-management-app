import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { es } from '@/strings/es'
import { cn } from '@/lib/utils'

/** After a name: *Oculto*, *Inactivo*. In amber, something to be aware of. */
export function Tag({ warning = false, children }: { warning?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'ml-2 inline-block rounded-sm px-2 py-0.5 text-sm font-medium',
        warning ? 'bg-warning-soft text-warning-text' : 'bg-secondary text-secondary-foreground',
      )}
    >
      {children}
    </span>
  )
}

interface Heading {
  title: string
  count?: ReactNode
  children?: ReactNode
}

/** A section's title and how much it holds, on a soft band, and its main button
 *  below. */
export function ScreenHeading({ title, count, children }: Heading) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-wash p-6 text-center">
        <Title title={title} count={count} />
      </div>
      {children && <div className="flex flex-wrap justify-end gap-2">{children}</div>}
    </div>
  )
}

/** The same without the band, on one row with its buttons, where the list below
 *  needs the height. */
export function PlainHeading({ title, count, children }: Heading) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <Title title={title} count={count} />
      </div>
      {children}
    </div>
  )
}

function Title({ title, count }: Pick<Heading, 'title' | 'count'>) {
  return (
    <>
      <h2 className="text-page">{title}</h2>
      {count && <p className="text-muted-foreground">{count}</p>}
    </>
  )
}

/** In place of a list with nothing in it. */
export function EmptyState({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed bg-card p-12 text-center">
      <div className="space-y-1">
        <p className="text-xl font-medium">{title}</p>
        {hint && <p className="measure text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

/** A list couldn't be loaded, so nothing is known about it. */
export function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border bg-card p-6">
      <p className="text-destructive-text">{text}</p>
      <Button type="button" variant="outline" onClick={onRetry}>
        {es.common.retry}
      </Button>
    </div>
  )
}

const HIGHLIGHT_MS = 1400

/** Brings a saved row into view and marks it briefly. Row IDs in the page are
 *  `<prefix>-<id>`. */
export function useHighlight(prefix: string): [number | undefined, (id: number) => void] {
  const [target, setTarget] = useState<{ id: number }>()
  useEffect(() => {
    if (!target) return
    document.getElementById(`${prefix}-${target.id}`)?.scrollIntoView({ block: 'nearest' })
    const timer = setTimeout(() => setTarget(undefined), HIGHLIGHT_MS)
    return () => clearTimeout(timer)
  }, [prefix, target])
  return [target?.id, (id) => setTarget({ id })]
}
