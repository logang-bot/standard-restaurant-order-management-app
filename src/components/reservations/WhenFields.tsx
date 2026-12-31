import { TriangleAlertIcon } from 'lucide-react'
import { DayPicker } from '@/components/dates/DayPicker'
import { FieldError } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDay, formatDayInFull } from '@/lib/dates'
import { SHIFTS, type ReservationDay } from '@/lib/reservations'
import { cn } from '@/lib/utils'
import { es } from '@/strings/es'
import { TimePicker } from './TimePicker'
import type { ReservationFormState } from './useReservationForm'

const DAY_ERROR = 'reservation-day-error'
const TIME_ERROR = 'reservation-time-error'

/** "almuerzo de 11:00 a 16:00 y cena de 18:00 a 23:00". */
const hoursText = ({ hours }: ReservationDay) =>
  es.reservations.form.hoursOf(
    SHIFTS.filter((shift) => hours[shift].open).map((shift) =>
      es.reservations.shiftSpan(shift, hours[shift].starts, hours[shift].ends),
    ),
  )

/** The day and the time, and how they are understood, to read back to the
 *  customer. */
export function WhenFields({ form }: { form: ReservationFormState }) {
  const { state, dispatch, fields, day, today, lastDay, when, isClosed, isOver } = form
  const text = es.reservations.form
  const dayError = isOver ? text.dayOver : isClosed ? text.dayClosed : undefined
  const isOutside = !!day && !isClosed && !!when.time && !when.shift
  const timeError = isOutside ? text.outside(when.time!, hoursText(day)) : fields.errors.time

  function setTime(typed: string) {
    dispatch({ type: 'typed', field: 'time', text: typed })
    fields.clearError('time')
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label asChild>
            <p id="reservation-day">{es.reservations.day}</p>
          </Label>
          <DayPicker
            day={state.day}
            today={today ?? state.day}
            last={lastDay ?? state.day}
            label={formatDay(state.day)}
            side="right"
            aria-describedby={dayError && DAY_ERROR}
            className={cn('w-full justify-start px-3', dayError && 'border-destructive')}
            onPick={(picked) => dispatch({ type: 'day', day: picked })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="reservation-time">{es.reservations.time}</Label>
          <div className="relative">
            <Input
              id="reservation-time"
              autoComplete="off"
              maxLength={5}
              placeholder={text.timePlaceholder}
              className="pr-11 tabular-nums"
              aria-invalid={!!timeError}
              aria-describedby={timeError && TIME_ERROR}
              value={state.time}
              onChange={(event) => setTime(event.target.value)}
              onBlur={() => dispatch({ type: 'timeLeft' })}
            />
            <TimePicker
              day={day}
              time={when.time}
              className="absolute inset-y-0 right-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
              onPick={setTime}
            />
          </div>
        </div>
      </div>
      {dayError && <FieldError id={DAY_ERROR}>{dayError}</FieldError>}
      {timeError && <FieldError id={TIME_ERROR}>{timeError}</FieldError>}
      {!dayError && !isOutside && <ReadBack form={form} />}
    </div>
  )
}

function ReadBack({ form: { state, when } }: { form: ReservationFormState }) {
  const text = es.reservations.form
  const date = formatDayInFull(when.date)
  return (
    <>
      <div role="status" className="mt-4 rounded-md bg-accent px-4 py-3 text-center text-accent-foreground">
        <p className="text-lg font-medium">{when.time && when.shift ? text.readBack(date, when.time, when.shift) : date}</p>
        {when.date !== state.day && <p>{text.nightOf(formatDayInFull(state.day))}</p>}
      </div>
      {when.hasPassed && when.shift && (
        <p className="flex items-center gap-2 font-medium text-warning-text">
          <TriangleAlertIcon aria-hidden="true" className="size-5 shrink-0" />
          {text.passed}
        </p>
      )}
    </>
  )
}
