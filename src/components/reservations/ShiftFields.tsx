import { FieldError, SwitchField } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { HoursErrors } from '@/lib/reservationHours'
import type { Shift, ShiftHours } from '@/lib/reservations'
import { es } from '@/strings/es'

const TIMES = ['starts', 'ends'] as const

/** Lunch or dinner: a switch, and from when to when. */
export function ShiftFields({
  shift,
  hours,
  errors,
  onChange,
}: {
  shift: Shift
  /** As they are typed. */
  hours: ShiftHours
  errors: HoursErrors
  onChange: (changes: Partial<ShiftHours>) => void
}) {
  const text = es.reservations
  const wrong = TIMES.filter((time) => errors[`${shift}.${time}`])
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">{text.shifts[shift]}</legend>
      <SwitchField label={text.shifts[shift]} checked={hours.open} onChange={(open) => onChange({ open })} />
      {hours.open ? (
        <div className="flex gap-4">
          {TIMES.map((time) => {
            const id = `${shift}-${time}`
            const isWrong = wrong.includes(time)
            return (
              <div key={time} className="space-y-2">
                <Label htmlFor={id}>{text.hours[time]}</Label>
                <Input
                  id={id}
                  autoComplete="off"
                  maxLength={5}
                  className="w-28 tabular-nums"
                  aria-invalid={isWrong}
                  aria-describedby={isWrong ? `${id}-error` : undefined}
                  value={hours[time]}
                  onChange={(event) => onChange({ [time]: event.target.value })}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-muted-foreground">{text.hours.off}</p>
      )}
      {wrong.map((time) => (
        <FieldError key={time} id={`${shift}-${time}-error`}>
          {errors[`${shift}.${time}`]}
        </FieldError>
      ))}
    </fieldset>
  )
}
