import { TriangleAlertIcon } from 'lucide-react'
import { useId } from 'react'
import { FieldError } from '@/components/ui/form'
import { PILL, PILL_ON } from '@/components/ui/pill'
import type { Fit } from '@/lib/reservationTables'
import type { ReservedTable } from '@/lib/reservations'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'

/** How well the chosen tables fit, with what the number of people was. */
function fitText(fit: Fit, people: number | undefined): string {
  const text = es.reservations.form
  switch (fit.kind) {
    case 'fits':
      return text.fits(fit.seats)
    case 'missing':
      return text.seatsMissing(fit.seats)
    case 'joinTables':
      return text.joinTables(people ?? 0)
  }
}

/** The tables that nobody has reserved for that lunch or dinner. */
export function TablePicker({
  free,
  chosen,
  fit,
  people,
  hint,
  warning,
  error,
  onToggle,
}: {
  free: ReservedTable[]
  chosen: ReservedTable[]
  fit: Fit | undefined
  people: number | undefined
  /** Why there is none yet. */
  hint: string | undefined
  /** What happened to the ones that were chosen, or that there is none left. */
  warning: string | undefined
  error: string | undefined
  onToggle: (table: ReservedTable) => void
}) {
  const id = useId()
  const text = es.reservations.form
  return (
    <fieldset className="min-w-0" data-invalid={!!error} aria-describedby={error ? id : undefined}>
      <legend className="mb-2 font-medium">{text.tables}</legend>
      <div role="status" className="mb-3 empty:mb-0">
        {warning && (
          <p className="flex gap-3 rounded-md bg-warning-soft px-4 py-3 font-medium text-warning-text">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{warning}</span>
          </p>
        )}
      </div>
      {hint && <p className="text-muted-foreground">{hint}</p>}
      {free.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {free.map((table) => {
            const isChosen = chosen.includes(table)
            return (
              <label
                key={table.id}
                className={cn(
                  PILL,
                  'relative holds-key-focus:outline-3 holds-key-focus:outline-offset-2 holds-key-focus:outline-ring',
                  isChosen && PILL_ON,
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  aria-label={text.table(table.name, table.seats)}
                  checked={isChosen}
                  onChange={() => onToggle(table)}
                />
                <span className="min-w-0 wrap-anywhere">{table.name}</span>
                <span>{text.seats(table.seats)}</span>
              </label>
            )
          })}
        </div>
      )}
      <p role="status" className={cn('mt-2 font-medium empty:mt-0', fit?.kind === 'fits' ? 'text-success-text' : 'text-warning-text')}>
        {fit && fitText(fit, people)}
      </p>
      {error && (
        <div className="mt-2">
          <FieldError id={id}>{error}</FieldError>
        </div>
      )}
    </fieldset>
  )
}
