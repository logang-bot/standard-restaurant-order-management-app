import { TextField } from '@/components/ui/form'
import { es } from '@/strings/es'

/** The backend checks the same range (backend/src/settings.rs). */
const MIN_MINUTES = 1
const MAX_MINUTES = 60

export const validMinutes = (text: string) =>
  /^\d+$/.test(text.trim()) && Number(text) >= MIN_MINUTES && Number(text) <= MAX_MINUTES

/** Minutes, for the idle lock, the hidden screen and the duplicate warning. */
export function MinutesField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string
  label: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <TextField
        id={id}
        label={label}
        inputMode="numeric"
        maxLength={4}
        className="w-28 tabular-nums"
        error={error}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // With an error, the field is described by that instead.
        {...(!error && { 'aria-describedby': `${id}-range` })}
      />
      {!error && (
        <p id={`${id}-range`} className="text-muted-foreground">
          {es.settings.minutesRange}
        </p>
      )}
    </div>
  )
}
