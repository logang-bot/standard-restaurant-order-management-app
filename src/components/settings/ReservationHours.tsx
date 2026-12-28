import { useConnection } from '@/components/ConnectionProvider'
import { LoadFailed } from '@/components/manage/parts'
import { LeftOutDialog } from '@/components/reservations/LeftOutDialog'
import { ShiftFields } from '@/components/reservations/ShiftFields'
import { useHoursForm } from '@/components/reservations/useHoursForm'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/form'
import { useToast } from '@/components/ui/toast'
import { useAnswer } from '@/lib/answer'
import { formatDay } from '@/lib/dates'
import { RESERVATIONS, SHIFTS, type Hours } from '@/lib/reservations'
import { es } from '@/strings/es'

const PATH = `${RESERVATIONS}/settings`
const RELOAD_ON = ['reservations.changed']

/** Shape of `/api/reservations/settings` (see backend/src/reservations/hours.rs). */
interface UsualHours {
  hours: Hours
  dayStart: string
}

/** The hours of every day that wasn't given its own. */
export function ReservationHours() {
  const { data, failed, retry, reload } = useAnswer<UsualHours>(PATH, RELOAD_ON)
  if (failed) return <LoadFailed text={es.reservations.hours.loadFailed} onRetry={retry} />
  return data && <HoursForm usual={data} reload={reload} />
}

function HoursForm({ usual, reload }: { usual: UsualHours; reload: () => Promise<void> }) {
  const { api } = useConnection()
  const { showDone } = useToast()
  const text = es.reservations.hours

  async function send(hours: Hours, confirmed: number) {
    await api.send<void>('PUT', PATH, { hours, confirmed })
    await reload()
  }

  const { form, errors, saving, typed, change, submit, leftOut, confirm, goBack } = useHoursForm<Hours>({
    saved: usual.hours,
    dayStart: usual.dayStart,
    send,
    onSaved: () => showDone(text.savedUsual),
  })

  return (
    <>
      <form
        ref={form}
        noValidate
        aria-labelledby="reservation-hours-title"
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="space-y-4">
          <h3 id="reservation-hours-title" className="text-lg font-bold">
            {text.usualTitle}
          </h3>
          <p className="measure">{text.usualText}</p>
        </div>
        {SHIFTS.map((shift) => (
          <ShiftFields
            key={shift}
            shift={shift}
            hours={typed[shift]}
            errors={errors}
            onChange={(changes) => change(shift, changes)}
          />
        ))}
        {errors.form && <FieldError>{errors.form}</FieldError>}
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {es.common.save}
        </Button>
      </form>
      {leftOut && (
        <LeftOutDialog count={leftOut.count} firstDay={formatDay(leftOut.day)} onConfirm={confirm} onClose={goBack} />
      )}
    </>
  )
}
