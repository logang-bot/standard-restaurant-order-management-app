import { useConnection } from '@/components/ConnectionProvider'
import { Button } from '@/components/ui/button'
import { FormDialog } from '@/components/ui/form-dialog'
import { useToast } from '@/components/ui/toast'
import { formatDateTime, formatDayInFull } from '@/lib/dates'
import { RESERVATIONS, SHIFTS, type Hours, type ReservationDay } from '@/lib/reservations'
import { es } from '@/strings/es'
import { LeftOutDialog } from './LeftOutDialog'
import { ShiftFields } from './ShiftFields'
import { useHoursForm } from './useHoursForm'

/** The hours of one day. Anyone who is working can change them: it is needed with
 *  the customer on the phone. */
export function DayHours({
  day,
  reload,
  onClose,
}: {
  day: ReservationDay
  reload: () => Promise<void>
  onClose: () => void
}) {
  const { api } = useConnection()
  const { showDone } = useToast()
  const text = es.reservations.hours

  async function send(hours: Hours | null, confirmed: number) {
    await api.send<void>('PUT', `${RESERVATIONS}/days/${day.businessDay}/hours`, { hours, confirmed })
    showDone(text.saved)
    await reload()
  }

  const { form, errors, saving, typed, change, submit, sendNow, leftOut, confirm, goBack } = useHoursForm<null>({
    saved: day.hours,
    dayStart: day.dayStart,
    send,
    onSaved: onClose,
  })
  const isSame = (hours: Hours) => JSON.stringify(hours) === JSON.stringify(day.hours)

  return (
    <>
      <FormDialog
        title={text.of(formatDayInFull(day.businessDay))}
        submitLabel={es.common.save}
        closeLabel={es.reservations.form.back}
        form={form}
        saving={saving}
        error={errors.form}
        onSubmit={() => submit(isSame)}
        onClose={onClose}
      >
        <p className="text-center text-pretty">{text.onlyThisDay}</p>
        {SHIFTS.map((shift) => (
          <ShiftFields
            key={shift}
            shift={shift}
            hours={typed[shift]}
            errors={errors}
            onChange={(changes) => change(shift, changes)}
          />
        ))}
        {day.ownHours && (
          <div className="flex flex-col items-start gap-3 rounded-md bg-secondary p-4">
            <p>{text.own(day.ownHours.changedBy.name, formatDateTime(new Date(day.ownHours.changedAt)))}</p>
            <Button type="button" variant="outline" disabled={saving} onClick={() => sendNow(null)}>
              {text.backToUsual}
            </Button>
          </div>
        )}
      </FormDialog>
      {leftOut && <LeftOutDialog count={leftOut.count} onConfirm={confirm} onClose={goBack} />}
    </>
  )
}
