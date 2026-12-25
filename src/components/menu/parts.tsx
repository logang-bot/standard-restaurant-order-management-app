import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useMenu, type CategoryColor } from '@/lib/menu'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

// Written out, because Tailwind only generates the classes it finds.
const DOT: Record<CategoryColor, string> = {
  orange: 'bg-category-orange',
  red: 'bg-category-red',
  mustard: 'bg-category-mustard',
  brown: 'bg-category-brown',
  blue: 'bg-category-blue',
  purple: 'bg-category-purple',
  green: 'bg-category-green',
  pink: 'bg-category-pink',
}

/** A category's colour. Always next to its name, never the only sign. */
export function CategoryDot({ color, className }: { color: CategoryColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-color={color}
      className={cn('size-3 shrink-0 rounded-full', DOT[color], className)}
    />
  )
}

/** Shared by the filter's buttons and the forms' radio buttons. */
export const PILL =
  'inline-flex min-h-10 max-w-full items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-left font-semibold text-card-foreground transition-colors hover:bg-secondary'
export const PILL_ON = 'border-primary bg-accent text-accent-foreground hover:bg-accent'

/** *Oculto* / *Oculta*. */
export function HiddenTag({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 inline-block rounded-sm bg-secondary px-2 py-0.5 text-sm font-semibold text-secondary-foreground">
      {children}
    </span>
  )
}

/** A section's title, how much it holds, and its main button. */
export function ScreenHeading({
  title,
  count,
  children,
}: {
  title: string
  count?: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        {count && <p className="text-muted-foreground">{count}</p>}
      </div>
      {children}
    </div>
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
        <p className="text-lg font-bold">{title}</p>
        {hint && <p className="measure text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

/** The menu couldn't be loaded, so nothing is known about it. */
export function MenuLoadFailed() {
  const { retry } = useMenu()
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-lg border bg-card p-6">
      <p className="text-destructive-text">{es.menu.loadFailed}</p>
      <Button variant="outline" onClick={retry}>
        {es.common.retry}
      </Button>
    </div>
  )
}

/** One choice of several, all in view. */
export function RadioPills<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  error,
}: {
  legend: string
  options: { value: T; label: string; color: CategoryColor }[]
  value: T
  onChange: (value: T) => void
  error?: string
}) {
  const id = useId()
  return (
    <fieldset
      className="min-w-0 space-y-2"
      data-invalid={!!error}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              PILL,
              'has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
              option.value === value && PILL_ON,
            )}
          >
            <input
              type="radio"
              name={id}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <CategoryDot color={option.color} />
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
          </label>
        ))}
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  )
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="measure text-destructive-text">
      {children}
    </p>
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
