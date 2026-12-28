import { shiftAt } from './reservationHours'
import { fitOf, freeTables, suggestTable } from './reservationTables'
import { isClosed, timeOf, type Reservation, type ReservationDay, type ReservedTable, type Shift } from './reservations'
import { calendarDay, parseTime, parseTyping, wallClock } from './timeOfDay'

/** The backend checks the same limits (backend/src/reservations/content.rs). */
export const MAX_PHONE = 20
export const MAX_NOTE = 200
const MAX_PEOPLE = 200
const MIN_PHONE_DIGITS = 7
export const MAX_TABLES = 20

export type TypedField = 'customerName' | 'phone' | 'time' | 'people' | 'note'

export interface FormState extends Record<TypedField, string> {
  day: string
  /** More of the time can come. */
  isTypingTime: boolean
  /** What the user chose. Until then the smallest table that fits is. */
  tables: ReservedTable[] | undefined
}

export type FormAction =
  | { type: 'typed'; field: TypedField; text: string }
  | { type: 'timeLeft' }
  | { type: 'day'; day: string }
  /** `chosen` are the ones on screen: from here on they are the user's. */
  | { type: 'table'; table: ReservedTable; chosen: ReservedTable[] }

export const newForm = (day: string): FormState => ({
  customerName: '',
  phone: '',
  time: '',
  people: '',
  note: '',
  day,
  isTypingTime: false,
  tables: undefined,
})

export const formOf = (reservation: Reservation): FormState => ({
  customerName: reservation.customerName,
  phone: reservation.phone,
  time: timeOf(reservation),
  people: String(reservation.people ?? ''),
  note: reservation.note,
  day: reservation.businessDay,
  isTypingTime: false,
  tables: reservation.tables,
})

export function filling(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case 'typed':
      return { ...state, [action.field]: action.text, isTypingTime: action.field === 'time' || state.isTypingTime }
    case 'timeLeft':
      return { ...state, isTypingTime: false }
    case 'day':
      return { ...state, day: action.day }
    case 'table':
      return { ...state, tables: toggled(action.chosen, action.table) }
  }
}

function toggled(chosen: ReservedTable[], table: ReservedTable): ReservedTable[] {
  const rest = chosen.filter(({ id }) => id !== table.id)
  return rest.length < chosen.length ? rest : [...rest, table]
}

/** Something that was sent. It may have been saved without an answer, and then it
 *  is what holds its tables. */
export interface Sent {
  content: Content
  shift: Shift
}

/** What the form is filled against. */
export interface FormContext {
  /** The day that is chosen, once it has loaded. */
  day: ReservationDay | undefined
  /** The reservation that is being changed. */
  editing: Reservation | undefined
  /** What may have been saved, for all the form knows. */
  sent?: Sent[]
  now: Date
}

/** The day and time, understood. */
export interface When {
  time: string | undefined
  /** `undefined` while the time isn't one when reservations are taken. */
  shift: Shift | undefined
  /** The date of the calendar, the next one after midnight. */
  date: string
  hasPassed: boolean
}

export function whenOf(state: FormState, { day, editing, now }: FormContext): When {
  const time = state.isTypingTime ? parseTyping(state.time) : parseTime(state.time)
  if (!day || !time) return { time, shift: undefined, date: state.day, hasPassed: false }
  const date = calendarDay(state.day, time, day.dayStart)
  return {
    time,
    shift: keptShift(`${date}T${time}`, editing) ?? shiftAt(time, day.hours, day.dayStart),
    date,
    hasPassed: state.day === day.today && `${date}T${time}` < wallClock(now),
  }
}

/** A reservation keeps its shift while its day and time stay, whatever the hours
 *  are now. */
const keptShift = (startsAt: string, editing: Reservation | undefined) =>
  editing?.startsAt === startsAt ? editing.shift : undefined

/** The tables on offer and the chosen ones. */
export function tablesOf(state: FormState, { day, editing, sent }: FormContext, shift: Shift | undefined) {
  const own = { reservation: editing?.id, tables: tablesSentFor(sent, state.day, shift) }
  const free = day && shift ? freeTables(day.tables, shift, own) : []
  const people = peopleOf(state)
  const chosen = state.tables ? free.filter(({ id }) => state.tables!.some((table) => table.id === id)) : suggestTable(free, people)
  const lost = day && shift ? noLongerFree(state.tables ?? [], free) : []
  return { free, chosen, lost, fit: fitOf(free, chosen, people) }
}

const tablesSentFor = (sent: Sent[] | undefined, day: string, shift: Shift | undefined) =>
  (sent ?? []).filter((one) => one.content.day === day && one.shift === shift).flatMap(({ content }) => content.tableIds)

const noLongerFree = (chosenByUser: ReservedTable[], free: ReservedTable[]) =>
  chosenByUser.filter(({ id }) => !free.some((table) => table.id === id))

/** `undefined` when nobody said how many. */
export const peopleOf = ({ people }: FormState) => (people.trim() === '' ? undefined : Number(people))

export type Missing = 'customerName' | 'phone' | 'people' | 'time' | 'tables'

/** What keeps the form from being sent, in the order of its fields. */
export function missingIn(state: FormState, time: string | undefined, chosen: ReservedTable[]): Missing[] {
  const people = peopleOf(state)
  const digits = state.phone.replace(/\D/g, '').length
  const wrong: [Missing, boolean][] = [
    ['customerName', state.customerName.trim() === ''],
    ['phone', digits < MIN_PHONE_DIGITS || !/^[\d\s+()-]*$/.test(state.phone)],
    ['time', !time],
    ['people', people !== undefined && !(Number.isInteger(people) && people >= 1 && people <= MAX_PEOPLE)],
    ['tables', chosen.length === 0 || chosen.length > MAX_TABLES],
  ]
  return wrong.filter(([, isWrong]) => isWrong).map(([field]) => field)
}

/** The body of the request, once nothing is missing. A phone number that was
 *  pasted can have other spaces, which the backend refuses. */
export const contentOf = (state: FormState, time: string, chosen: ReservedTable[]) => ({
  customerName: state.customerName.trim(),
  phone: state.phone.trim().replace(/\s/g, ' '),
  day: state.day,
  time,
  people: peopleOf(state) ?? null,
  tableIds: chosen.map(({ id }) => id),
  note: state.note.trim(),
})
export type Content = ReturnType<typeof contentOf>

/** Whether a reservation says the same as something that was sent. */
export function isAsSent(reservation: Reservation, sent: Sent[]): boolean {
  const saved = textOf(contentOf(formOf(reservation), timeOf(reservation), reservation.tables))
  return sent.some(({ content }) => textOf(content) === saved)
}

const textOf = (content: Content) =>
  JSON.stringify({ ...content, tableIds: [...content.tableIds].sort((a, b) => a - b) })

/** Nothing can be reserved on that day, whatever the time. */
export const isDayClosed = (day: ReservationDay | undefined, editing: Reservation | undefined) =>
  !!day && isClosed(day.hours) && editing?.businessDay !== day.businessDay

