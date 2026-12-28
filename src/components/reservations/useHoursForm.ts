import { useState } from 'react'
import { useForm } from '@/components/ui/form'
import { ApiError, Cancelled } from '@/lib/api'
import { checkHours, type HoursField } from '@/lib/reservationHours'
import { SHIFTS, type Hours, type Shift, type ShiftHours } from '@/lib/reservations'

/** Hours that would leave reservations out, waiting for a confirmation. */
export interface LeftOut<T> {
  hours: T
  count: number
  /** The day of the first one. */
  day: string
}

/** What a refusal says about the reservations that would be left out. */
const leftOutOf = (err: unknown) =>
  err instanceof ApiError && err.code === 'hours_leave_reservations_out'
    ? (err.data as { count: number; day: string })
    : undefined

/** The hours of lunch and dinner as someone types them. What wasn't touched
 *  follows other windows. `T` is what can be sent: also `null` where the usual
 *  hours can be asked for again. */
export function useHoursForm<T>({
  saved,
  dayStart,
  send,
  onSaved,
}: {
  saved: Hours
  dayStart: string
  /** `confirmed` is how many reservations left out the user knows about. */
  send: (hours: T | Hours, confirmed: number) => Promise<void>
  onSaved: () => void
}) {
  const { form, errors, saving, refuse, clearError, save } = useForm<HoursField>()
  const [draft, setDraft] = useState<Partial<Record<Shift, Partial<ShiftHours>>>>({})
  const [leftOut, setLeftOut] = useState<LeftOut<T | Hours>>()
  const typed = { lunch: { ...saved.lunch, ...draft.lunch }, dinner: { ...saved.dinner, ...draft.dinner } }

  function change(shift: Shift, changes: Partial<ShiftHours>) {
    setDraft((current) => ({ ...current, [shift]: { ...current[shift], ...changes } }))
    for (const field of SHIFTS.flatMap((each): HoursField[] => [`${each}.starts`, `${each}.ends`])) clearError(field)
  }

  /** Gives whether it was saved. Otherwise it asks first. */
  async function request(hours: T | Hours, confirmed = 0): Promise<boolean> {
    try {
      await send(hours, confirmed)
    } catch (err) {
      const out = leftOutOf(err)
      if (!out) throw err
      setLeftOut({ hours, ...out })
      return false
    }
    setDraft({})
    onSaved()
    return true
  }

  function submit(isSame?: (hours: Hours) => boolean) {
    const checked = checkHours({ typed, saved, dayStart })
    if ('errors' in checked) return refuse(checked.errors)
    if (isSame?.(checked.hours)) return onSaved()
    sendNow(checked.hours)
  }

  function sendNow(hours: T | Hours) {
    void save(async () => void (await request(hours)), () => undefined)
  }

  /** One more can have arrived since: then it asks again. */
  async function confirm() {
    if (leftOut && !(await request(leftOut.hours, leftOut.count))) throw new Cancelled()
  }

  return { form, errors, saving, typed, change, submit, sendNow, leftOut, confirm, goBack: () => setLeftOut(undefined) }
}
