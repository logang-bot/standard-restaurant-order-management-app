import { useReducer, useState } from 'react'
import { useConnection } from '@/components/ConnectionProvider'
import { useForm, type FormErrors } from '@/components/ui/form'
import { ApiError, Cancelled } from '@/lib/api'
import { newKey } from '@/lib/key'
import {
  contentOf, filling, formOf, isAsSent, isDayClosed, MAX_TABLES, missingIn, newForm, peopleOf, tablesOf, whenOf,
  type Content, type FormState, type Missing, type Sent,
} from '@/lib/reservationForm'
import { RESERVATIONS, useReservationDay, type Reservation, type ReservedTable, type Shift } from '@/lib/reservations'
import { useNow } from '@/lib/useNow'
import { es } from '@/strings/es'

/** What the form is opened for. */
export type FormTarget = { day: string } | { reservation: Reservation }

/** Something that only another try, or a new form, can settle. */
type Outcome = 'alreadySaved' | 'gone'

const OUTCOMES: Record<string, Outcome | undefined> = {
  reservation_changed: 'gone',
  reservation_not_editable: 'gone',
  reservation_not_found: 'gone',
}
/** The day has the answer to these, once it loads again. */
const SHOWN_IN_THE_DAY = ['reservation_table_unavailable', 'reservation_outside_hours']
/** After these it is known what was saved. */
const SETTLED = [...SHOWN_IN_THE_DAY, 'reservation_key_used', 'reservation_changed']

/** What an earlier try saved, when that is why this one was refused. */
function savedBefore(code: string, about: unknown, sent: Sent[]): Reservation | undefined {
  const { reservation } = (about ?? {}) as { reservation?: Reservation }
  const isOurs = code === 'reservation_key_used' || (reservation && isAsSent(reservation, sent))
  return isOurs ? reservation : undefined
}

function errorsFor(missing: Missing[], chosen: ReservedTable[]): FormErrors<Missing> {
  const text = es.reservations.form
  const texts: Record<Missing, string> = {
    customerName: text.nameMissing,
    phone: text.phoneMissing,
    time: es.reservations.hours.notATime,
    people: text.peopleInvalid,
    tables: chosen.length > MAX_TABLES ? text.tooManyTables : text.tablesMissing,
  }
  return Object.fromEntries(missing.map((field) => [field, texts[field]]))
}

/** The form of a reservation: what was typed, what it means for the day that is
 *  chosen, and how it is saved. The day is loaded again whenever another window
 *  changes something, so the tables are always the ones of now. */
export function useReservationForm(
  target: FormTarget,
  onSaved: (reservation: Reservation, isNew: boolean) => void,
) {
  const { api } = useConnection()
  const now = useNow()
  const fields = useForm<Missing>()
  const [key] = useState(newKey)
  /** The one that is being changed: also a new one that had been saved already. */
  const [editing, setEditing] = useState('reservation' in target ? target.reservation : undefined)
  const [outcome, setOutcome] = useState<Outcome>()
  const [sent, setSent] = useState<Sent[]>([])
  const [state, dispatch] = useReducer(filling, target, (from) => ('day' in from ? newForm(from.day) : formOf(from.reservation)))

  const { data, failed, retry, reload } = useReservationDay(state.day)
  const day = data?.businessDay === state.day ? data : undefined
  const context = { day, editing, sent, now }
  const when = whenOf(state, context)
  const tables = tablesOf(state, context, when.shift)
  const isClosed = isDayClosed(day, editing)
  const isOver = !!day && state.day < day.today

  function submit() {
    if (!day || fields.saving) return
    const settled: FormState = { ...state, isTypingTime: false }
    dispatch({ type: 'timeLeft' })
    const { time, shift } = whenOf(settled, context)
    const missing = missingIn(settled, time, tables.chosen).filter((field) => field !== 'tables' || (shift && tables.free.length > 0))
    if (missing.length > 0 || !time || !shift || tables.chosen.length === 0 || isOver) return fields.refuse(errorsFor(missing, tables.chosen))
    void fields.save(() => send(contentOf(settled, time, tables.chosen), shift), () => undefined)
  }

  async function send(content: Content, shift: Shift) {
    setOutcome(undefined)
    setSent((before) => [...before, { content, shift }])
    try {
      const saved = editing
        ? await api.send<Reservation>('PUT', `${RESERVATIONS}/${editing.id}`, { ...content, version: editing.version })
        : await api.send<Reservation>('POST', RESERVATIONS, { ...content, idempotencyKey: key })
      onSaved(saved, !editing)
    } catch (err) {
      await understand(err)
    }
  }

  /** Throws what the form has nothing better to say about. */
  async function understand(err: unknown) {
    const { code, data: about } = err instanceof ApiError ? err : { code: 'unknown', data: undefined }
    if (code === 'network') return fields.refuse({ form: es.reservations.form.notSaved })
    const saved = savedBefore(code, about, sent)
    if (saved) setEditing(saved)
    if (SETTLED.includes(code)) setSent([])
    if (SHOWN_IN_THE_DAY.includes(code)) await reload()
    const next = saved ? 'alreadySaved' : OUTCOMES[code]
    setOutcome(next)
    throw next ? new Cancelled() : err
  }

  return {
    fields, state, dispatch, day, today: data?.today, lastDay: data?.lastDay, loadFailed: failed, retry,
    when, tables, people: peopleOf(state), isClosed, isOver, isEditing: !!editing, outcome, submit,
  }
}

export type ReservationFormState = ReturnType<typeof useReservationForm>
