import { LoadFailed } from '@/components/manage/parts'
import { TextField } from '@/components/ui/form'
import { FormDialog } from '@/components/ui/form-dialog'
import { MAX_CUSTOMER_NAME } from '@/lib/draft'
import { MAX_NOTE, MAX_PHONE, type TypedField } from '@/lib/reservationForm'
import type { Reservation, ReservedTable, Shift } from '@/lib/reservations'
import { es } from '@/strings/es'
import { TablePicker } from './TablePicker'
import { useReservationForm, type FormTarget, type ReservationFormState } from './useReservationForm'
import { useTakenTables } from './useTakenTables'
import { WhenFields } from './WhenFields'

/** Takes a reservation, or changes one. In the order of a phone call: the tables
 *  come after the time, which decides whether it is lunch or dinner. */
export function ReservationForm({
  target,
  returnFocus,
  onClose,
  onSaved,
}: {
  target: FormTarget
  /** For one that is opened from a menu. */
  returnFocus?: () => HTMLElement | null
  onClose: () => void
  onSaved: (reservation: Reservation, isNew: boolean) => void
}) {
  const form = useReservationForm(target, onSaved)
  const taken = useTakenTables(form)
  const { fields, state, dispatch, tables, people, isEditing, outcome } = form
  const text = es.reservations.form
  const isGone = outcome === 'gone'

  /** What every text field has. */
  const typing = (field: Exclude<TypedField, 'time'>) => ({
    id: `reservation-${field}`,
    value: state[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      dispatch({ type: 'typed', field, text: event.target.value })
      if (field !== 'note') fields.clearError(field)
    },
  })

  return (
    <FormDialog
      title={isEditing ? text.change : es.reservations.new}
      submitLabel={isGone ? undefined : isEditing ? es.menu.saveChanges : text.save}
      closeLabel={isGone ? es.common.close : text.back}
      form={fields.form}
      saving={fields.saving}
      error={outcome ? text[outcome] : fields.errors.form}
      returnFocus={returnFocus}
      onSubmit={form.submit}
      onClose={onClose}
    >
      <TextField label={text.name} maxLength={MAX_CUSTOMER_NAME} error={fields.errors.customerName} {...typing('customerName')} />
      <TextField
        label={text.phone}
        maxLength={MAX_PHONE}
        inputMode="tel"
        placeholder={text.phonePlaceholder}
        error={fields.errors.phone}
        {...typing('phone')}
      />
      <WhenFields form={form} />
      <TextField
        label={text.people}
        hint={es.common.optional}
        maxLength={3}
        inputMode="numeric"
        className="w-28 tabular-nums"
        error={fields.errors.people}
        {...typing('people')}
      />
      {form.loadFailed ? (
        <LoadFailed text={es.reservations.dayFailed} onRetry={form.retry} />
      ) : (
        <TablePicker
          free={tables.free}
          chosen={tables.chosen}
          fit={tables.fit}
          people={people}
          hint={hintOf(form)}
          warning={warningOf(form, taken)}
          error={fields.errors.tables}
          onToggle={(table) => {
            dispatch({ type: 'table', table, chosen: tables.chosen })
            fields.clearError('tables')
          }}
        />
      )}
      <TextField
        label={text.note}
        hint={es.common.optional}
        maxLength={MAX_NOTE}
        placeholder={text.notePlaceholder}
        {...typing('note')}
      />
    </FormDialog>
  )
}

/** What has to be filled in before there are tables to offer. */
function hintOf({ day, when, isClosed, isOver }: ReservationFormState): string | undefined {
  const text = es.reservations.form
  if (isClosed || isOver) return text.dayFirst
  if (!when.time) return text.timeFirst
  return day && !when.shift ? text.validTimeFirst : undefined
}

function warningOf({ day, when: { shift }, tables }: ReservationFormState, taken: ReservedTable[]): string | undefined {
  const text = es.reservations.form
  if (!day || !shift) return undefined
  if (tables.free.length === 0) {
    const other: Shift = shift === 'lunch' ? 'dinner' : 'lunch'
    return `${text.full[shift]} ${day.hours[other].open ? text.tryAnother[shift] : text.tryAnotherDay}`
  }
  return taken.length > 0 ? text.lost(taken.map(({ name }) => name), tables.chosen.length === 0) : undefined
}
